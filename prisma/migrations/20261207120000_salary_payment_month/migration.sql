-- Which month each salary or bonus payment is for. Earlier payments are taken to be for the month they were paid in
-- (Tashkent time), which is how they have been counted until now.
ALTER TABLE "SalaryPayment" ADD COLUMN "forMonth" TEXT;
UPDATE "SalaryPayment" SET "forMonth" = to_char("createdAt" + interval '5 hours', 'YYYY-MM');
ALTER TABLE "SalaryPayment" ALTER COLUMN "forMonth" SET NOT NULL;
