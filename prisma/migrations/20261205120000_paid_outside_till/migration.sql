-- Supplier money that did not come out of the till.
ALTER TABLE "GoodsReceipt" ADD COLUMN "outsideTill" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "SupplierPayment" ADD COLUMN "outsideTill" BOOLEAN NOT NULL DEFAULT false;
