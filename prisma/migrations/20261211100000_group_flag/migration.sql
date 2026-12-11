-- Editor-set flags of a variant group (the catalogue shows one card per group): "Design icons" filter.
-- Keyed by the group key (the product's groupKey, or its id when it has none), so a flag covers every variant.
CREATE TABLE IF NOT EXISTS "GroupFlag" (
  "groupKey"   TEXT NOT NULL,
  "designIcon" BOOLEAN NOT NULL DEFAULT false,
  "updatedAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GroupFlag_pkey" PRIMARY KEY ("groupKey")
);
CREATE INDEX IF NOT EXISTS "GroupFlag_designIcon_idx" ON "GroupFlag"("designIcon");
