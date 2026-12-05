-- Photo URLs get their own cache version, so sales and repricing no longer force photos to be downloaded again.
ALTER TABLE "Product" ADD COLUMN "imagesUpdatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
UPDATE "Product" SET "imagesUpdatedAt" = "updatedAt";

CREATE INDEX "Sale_customerId_idx" ON "Sale"("customerId");
CREATE INDEX "SaleItem_saleId_idx" ON "SaleItem"("saleId");
CREATE INDEX "SaleItem_productId_idx" ON "SaleItem"("productId");
