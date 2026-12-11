-- Manufacturing lead time shown on the card of a made-to-order product ("6–8 wks"), typed by an editor.
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "leadTime" TEXT;
