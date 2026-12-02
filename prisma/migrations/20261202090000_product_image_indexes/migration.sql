-- Photos are read per product on every catalogue and product page, and looked up by url when copied to our storage.
CREATE INDEX IF NOT EXISTS "ProductImage_productId_idx" ON "ProductImage"("productId");
CREATE INDEX IF NOT EXISTS "ProductImage_url_idx" ON "ProductImage"("url");
