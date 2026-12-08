-- Priced extras of a product (cushions, covers, feet, surcharges…) as add-ons the buyer ticks on the product page,
-- instead of text with prices in the description.
--
-- A row with a groupKey belongs to every variant of that design; a row with a productId belongs to that one variant.
-- priceCents may be negative (a discount) or NULL (a percentage or "on request": `note` says what applies).

BEGIN;
SET LOCAL lock_timeout = '30s';

CREATE TABLE "ProductOption" (
  "id"         TEXT NOT NULL,
  "groupKey"   TEXT,
  "productId"  TEXT,
  "section"    TEXT NOT NULL DEFAULT '',
  "label"      TEXT NOT NULL,
  "priceCents" INTEGER,
  "note"       TEXT NOT NULL DEFAULT '',
  "sort"       INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "ProductOption_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ProductOption_owner_check" CHECK (("groupKey" IS NULL) <> ("productId" IS NULL)),
  CONSTRAINT "ProductOption_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX "ProductOption_groupKey_idx" ON "ProductOption"("groupKey");
CREATE INDEX "ProductOption_productId_idx" ON "ProductOption"("productId");

COMMIT;
