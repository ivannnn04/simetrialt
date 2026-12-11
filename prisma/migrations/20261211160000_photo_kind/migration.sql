-- What a product photo shows, detected automatically from its background: "cutout" (product on a plain studio background)
-- or "interior" (room / outdoor scene). Keyed by the photo URL; photos whose kind is unclear have no row.
CREATE TABLE IF NOT EXISTS "PhotoKind" (
  "url"       TEXT NOT NULL,
  "kind"      TEXT NOT NULL,
  "score"     REAL,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PhotoKind_pkey" PRIMARY KEY ("url")
);
