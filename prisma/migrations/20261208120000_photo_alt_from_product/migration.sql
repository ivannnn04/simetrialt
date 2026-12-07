-- "alt" repeated the product name on every photo row. ProductPhoto no longer stores it; the ProductImage view takes it from the product.
-- The table is rewritten (not just updated) so the space is given back at once.

BEGIN;
SET LOCAL lock_timeout = '30s';
SET LOCAL statement_timeout = 0;

DROP VIEW "ProductImage";

CREATE TABLE "ProductPhoto_new" (
  "id"        TEXT NOT NULL,
  "url"       TEXT NOT NULL,
  "sort"      INTEGER NOT NULL DEFAULT 0,
  "groupKey"  TEXT,
  "productId" TEXT
);
INSERT INTO "ProductPhoto_new"("id", "url", "sort", "groupKey", "productId")
  SELECT "id", "url", "sort", "groupKey", "productId" FROM "ProductPhoto";

DO $$
BEGIN
  IF (SELECT count(*) FROM "ProductPhoto") <> (SELECT count(*) FROM "ProductPhoto_new") THEN
    RAISE EXCEPTION 'ProductPhoto copy is incomplete';
  END IF;
END $$;

DROP TABLE "ProductPhoto";
ALTER TABLE "ProductPhoto_new" RENAME TO "ProductPhoto";
ALTER TABLE "ProductPhoto" ADD CONSTRAINT "ProductPhoto_pkey" PRIMARY KEY ("id");
ALTER TABLE "ProductPhoto" ADD CONSTRAINT "ProductPhoto_owner_check" CHECK (("groupKey" IS NULL) <> ("productId" IS NULL));
ALTER TABLE "ProductPhoto" ADD CONSTRAINT "ProductPhoto_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON UPDATE CASCADE ON DELETE CASCADE;
CREATE INDEX "ProductPhoto_productId_idx" ON "ProductPhoto"("productId");
CREATE INDEX "ProductPhoto_groupKey_idx" ON "ProductPhoto"("groupKey");
CREATE INDEX "ProductPhoto_url_idx" ON "ProductPhoto"("url");

CREATE VIEW "ProductImage" AS
  SELECT pp.id, pp.url, p.name AS alt, pp.sort, pp."productId"
  FROM "ProductPhoto" pp JOIN "Product" p ON p.id = pp."productId"
  WHERE pp."productId" IS NOT NULL
  UNION ALL
  SELECT pp.id, pp.url, p.name AS alt, pp.sort, p.id AS "productId"
  FROM "ProductPhoto" pp JOIN "Product" p ON p."groupKey" = pp."groupKey"
  WHERE pp."groupKey" IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM "ProductPhoto" o WHERE o."productId" = p.id);

COMMIT;
