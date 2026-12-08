-- Refunds of cancelled mixed sales were one MIXED entry, which no balance counted. Split them into the cash and
-- card that went back, taken from the sale named in the note.
INSERT INTO "LedgerEntry" ("id", "storeId", "branchId", "direction", "amount", "method", "category", "note", "createdAt")
SELECT 'split_' || l."id", l."storeId", l."branchId", l."direction", s."cardAmount", 'CARD', l."category", l."note", l."createdAt"
FROM "LedgerEntry" l
JOIN "Sale" s ON s."storeId" = l."storeId" AND l."note" = 'Savdo bekor qilindi: ' || s."id"
WHERE l."method" = 'MIXED' AND l."direction" = 'OUT' AND l."saleId" IS NULL AND s."cashAmount" > 0 AND s."cardAmount" > 0;

UPDATE "LedgerEntry" l SET "method" = 'CASH', "amount" = s."cashAmount"
FROM "Sale" s
WHERE s."storeId" = l."storeId" AND l."note" = 'Savdo bekor qilindi: ' || s."id"
  AND l."method" = 'MIXED' AND l."direction" = 'OUT' AND l."saleId" IS NULL AND s."cashAmount" > 0 AND s."cardAmount" > 0;
