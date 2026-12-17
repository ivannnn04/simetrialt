CREATE TABLE "ProductAccessory" (
    "id" TEXT NOT NULL,
    "groupKey" TEXT NOT NULL,
    "accessoryKey" TEXT NOT NULL,
    "required" BOOLEAN NOT NULL DEFAULT false,
    "note" TEXT NOT NULL DEFAULT '',
    "sort" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "ProductAccessory_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ProductAccessory_groupKey_accessoryKey_key" ON "ProductAccessory"("groupKey", "accessoryKey");
CREATE INDEX "ProductAccessory_accessoryKey_idx" ON "ProductAccessory"("accessoryKey");
