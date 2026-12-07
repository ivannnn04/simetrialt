-- One summary row per variant group (about 5 000 rows instead of 160 000 products): the catalogue list is sorted, counted
-- and paged from it. The database keeps it up to date itself: every insert / update / delete on "Product" refreshes the
-- groups it touched (statement-level triggers), so imports and the admin need no extra step.
BEGIN;
SET LOCAL lock_timeout = '30s';
SET LOCAL statement_timeout = 0;

CREATE TABLE "ProductGroupStat" (
  "groupKey"   TEXT NOT NULL,
  "n"          INTEGER NOT NULL,
  "brand"      TEXT,
  "typology"   TEXT,
  "categoryId" TEXT,
  "repRelevance" TEXT NOT NULL,
  "repNewest"    TEXT NOT NULL,
  "repPriceAsc"  TEXT NOT NULL,
  "repPriceDesc" TEXT NOT NULL,
  "repName"      TEXT NOT NULL,
  "maxUpdated" TIMESTAMP(3) NOT NULL,
  "maxCreated" TIMESTAMP(3) NOT NULL,
  "minPrice"   INTEGER NOT NULL,
  "maxPrice"   INTEGER NOT NULL,
  "minName"    TEXT NOT NULL,
  "minEff"     INTEGER NOT NULL,
  "maxEff"     INTEGER NOT NULL,
  "cheapPrice" INTEGER NOT NULL,
  "cheapSale"  INTEGER,
  "anyStock"   BOOLEAN NOT NULL,
  CONSTRAINT "ProductGroupStat_pkey" PRIMARY KEY ("groupKey")
);
CREATE INDEX "ProductGroupStat_maxUpdated_idx" ON "ProductGroupStat"("maxUpdated" DESC);
CREATE INDEX "ProductGroupStat_brand_idx" ON "ProductGroupStat"("brand");
CREATE INDEX "ProductGroupStat_typology_idx" ON "ProductGroupStat"("typology");
CREATE INDEX "ProductGroupStat_categoryId_idx" ON "ProductGroupStat"("categoryId");

-- rebuilds the rows of the given groups (all groups when keys is NULL)
CREATE FUNCTION "refresh_product_groups"(keys TEXT[]) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF keys IS NULL THEN DELETE FROM "ProductGroupStat"; ELSE DELETE FROM "ProductGroupStat" WHERE "groupKey" = ANY(keys); END IF;
  INSERT INTO "ProductGroupStat"("groupKey","n","brand","typology","categoryId","repRelevance","repNewest","repPriceAsc","repPriceDesc","repName",
    "maxUpdated","maxCreated","minPrice","maxPrice","minName","minEff","maxEff","cheapPrice","cheapSale","anyStock")
  SELECT g.k, COUNT(*)::int,
    (ARRAY_AGG(g.brand ORDER BY g."updatedAt" DESC, g.id))[1],
    (ARRAY_AGG(g.typology ORDER BY g."updatedAt" DESC, g.id))[1],
    (ARRAY_AGG(g."categoryId" ORDER BY g."updatedAt" DESC, g.id))[1],
    (ARRAY_AGG(g.id ORDER BY g."updatedAt" DESC, g.id))[1],
    (ARRAY_AGG(g.id ORDER BY g."createdAt" DESC, g.id))[1],
    (ARRAY_AGG(g.id ORDER BY g."priceCents" ASC, g.id))[1],
    (ARRAY_AGG(g.id ORDER BY g."priceCents" DESC, g.id))[1],
    (ARRAY_AGG(g.id ORDER BY g.name ASC, g.id))[1],
    MAX(g."updatedAt"), MAX(g."createdAt"), MIN(g."priceCents"), MAX(g."priceCents"), MIN(g.name),
    MIN(g.eff), MAX(g.eff),
    (ARRAY_AGG(g."priceCents" ORDER BY g.eff, g.id))[1],
    (ARRAY_AGG(g."salePriceCents" ORDER BY g.eff, g.id))[1],
    BOOL_OR(g."inStock")
  FROM (
    SELECT COALESCE(p."groupKey", p.id) AS k, p.*,
           (CASE WHEN p."salePriceCents" IS NOT NULL AND p."salePriceCents" < p."priceCents" THEN p."salePriceCents" ELSE p."priceCents" END) AS eff
    FROM "Product" p
    WHERE p.published = true
      AND (keys IS NULL OR p."groupKey" = ANY(keys) OR (p."groupKey" IS NULL AND p.id = ANY(keys)))
  ) g
  GROUP BY g.k;
END $$;

CREATE FUNCTION "product_group_stat_ins"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM "refresh_product_groups"(ARRAY(SELECT DISTINCT COALESCE("groupKey", id) FROM newrows));
  RETURN NULL;
END $$;
CREATE FUNCTION "product_group_stat_upd"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM "refresh_product_groups"(ARRAY(
    SELECT COALESCE("groupKey", id) FROM newrows UNION SELECT COALESCE("groupKey", id) FROM oldrows));
  RETURN NULL;
END $$;
CREATE FUNCTION "product_group_stat_del"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM "refresh_product_groups"(ARRAY(SELECT DISTINCT COALESCE("groupKey", id) FROM oldrows));
  RETURN NULL;
END $$;

CREATE TRIGGER "Product_group_stat_ins" AFTER INSERT ON "Product" REFERENCING NEW TABLE AS newrows FOR EACH STATEMENT EXECUTE FUNCTION "product_group_stat_ins"();
CREATE TRIGGER "Product_group_stat_upd" AFTER UPDATE ON "Product" REFERENCING OLD TABLE AS oldrows NEW TABLE AS newrows FOR EACH STATEMENT EXECUTE FUNCTION "product_group_stat_upd"();
CREATE TRIGGER "Product_group_stat_del" AFTER DELETE ON "Product" REFERENCING OLD TABLE AS oldrows FOR EACH STATEMENT EXECUTE FUNCTION "product_group_stat_del"();

SELECT "refresh_product_groups"(NULL);

-- the filtered live queries read the narrow index only
CREATE INDEX "Product_published_group_idx" ON "Product" ("groupKey", "id") INCLUDE ("updatedAt", "createdAt", "priceCents", "salePriceCents") WHERE published;

COMMIT;
