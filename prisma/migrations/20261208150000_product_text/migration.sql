-- Descriptions shared by every variant of a design will be stored once (the data is moved by a later migration).
CREATE TABLE "ProductText" (
  "groupKey"    TEXT NOT NULL,
  "description" TEXT NOT NULL,
  CONSTRAINT "ProductText_pkey" PRIMARY KEY ("groupKey")
);
