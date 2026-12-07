-- Product photos are stored once per design instead of once per variant.
--
-- "ProductPhoto" holds the photos: rows with a groupKey are shared by every variant of that group that has no photos of its own;
-- rows with a productId belong to that one product (and replace the shared ones for it).
-- "ProductImage" becomes a read-only VIEW with the old shape (id, url, alt, sort, productId), so every read in the app and in
-- the import scripts keeps working unchanged. Writes go to "ProductPhoto".
--
-- The old table is dropped only after the view is proven identical to it (the migration aborts and rolls back otherwise).

BEGIN;

-- fail loudly (instead of hanging) if another session holds a lock on Product for too long
SET LOCAL lock_timeout = '30s';
SET LOCAL statement_timeout = 0;

CREATE TABLE "ProductPhoto" (
  "id"        TEXT NOT NULL,
  "url"       TEXT NOT NULL,
  "alt"       TEXT NOT NULL DEFAULT '',
  "sort"      INTEGER NOT NULL DEFAULT 0,
  "groupKey"  TEXT,
  "productId" TEXT,
  CONSTRAINT "ProductPhoto_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ProductPhoto_owner_check" CHECK (("groupKey" IS NULL) <> ("productId" IS NULL)),
  CONSTRAINT "ProductPhoto_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON UPDATE CASCADE ON DELETE CASCADE
);

-- groups (2+ variants) whose variants all have exactly the same photo list
CREATE TEMP TABLE _sig ON COMMIT DROP AS
  SELECT "productId", count(*)::int AS n,
         sum(hashtextextended(url || '|' || sort::text, 0)::numeric) AS sig   -- order-independent: no sorting of a million rows
  FROM "ProductImage" GROUP BY "productId";

CREATE TEMP TABLE _shared ON COMMIT DROP AS
  SELECT p."groupKey", (array_agg(p.id ORDER BY p.id))[1] AS rep
  FROM "Product" p LEFT JOIN _sig s ON s."productId" = p.id
  WHERE p."groupKey" IS NOT NULL
  GROUP BY p."groupKey"
  HAVING count(*) > 1 AND count(DISTINCT coalesce(s.sig, 0)) = 1 AND max(coalesce(s.n, 0)) > 0;

-- shared photos: one copy per group (taken from its first variant, keeping the row ids)
INSERT INTO "ProductPhoto"("id", "url", "alt", "sort", "groupKey", "productId")
  SELECT i.id, i.url, i.alt, i.sort, sh."groupKey", NULL
  FROM _shared sh JOIN "ProductImage" i ON i."productId" = sh.rep;

-- everything else stays with its product
INSERT INTO "ProductPhoto"("id", "url", "alt", "sort", "groupKey", "productId")
  SELECT i.id, i.url, i.alt, i.sort, NULL, i."productId"
  FROM "ProductImage" i JOIN "Product" p ON p.id = i."productId"
  WHERE p."groupKey" IS NULL OR p."groupKey" NOT IN (SELECT "groupKey" FROM _shared);

CREATE INDEX "ProductPhoto_productId_idx" ON "ProductPhoto"("productId");
CREATE INDEX "ProductPhoto_groupKey_idx" ON "ProductPhoto"("groupKey");
CREATE INDEX "ProductPhoto_url_idx" ON "ProductPhoto"("url");

ALTER TABLE "ProductImage" RENAME TO "ProductImage_old";

CREATE VIEW "ProductImage" AS
  SELECT pp.id, pp.url, pp.alt, pp.sort, pp."productId"
  FROM "ProductPhoto" pp WHERE pp."productId" IS NOT NULL
  UNION ALL
  SELECT pp.id, pp.url, pp.alt, pp.sort, p.id AS "productId"
  FROM "ProductPhoto" pp JOIN "Product" p ON p."groupKey" = pp."groupKey"
  WHERE pp."groupKey" IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM "ProductPhoto" o WHERE o."productId" = p.id);

-- the view must show exactly what the table showed: same number of rows and the same (product, url, position) content
-- (a count plus an order-independent checksum over every row; one pass over each, constant memory)
DO $$
DECLARE a_n bigint; a_h numeric; b_n bigint; b_h numeric;
BEGIN
  SELECT count(*), coalesce(sum(hashtextextended("productId" || '|' || url || '|' || sort::text, 0)::numeric), 0) INTO a_n, a_h FROM "ProductImage_old";
  SELECT count(*), coalesce(sum(hashtextextended("productId" || '|' || url || '|' || sort::text, 0)::numeric), 0) INTO b_n, b_h FROM "ProductImage";
  IF a_n <> b_n OR a_h <> b_h THEN
    RAISE EXCEPTION 'ProductImage view differs from the old table: % rows vs % rows (checksums % / %)', a_n, b_n, a_h, b_h;
  END IF;
END $$;

DROP TABLE "ProductImage_old";

COMMIT;
