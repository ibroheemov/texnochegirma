-- The bot's staff contact, separate from the Telegram username printed on receipts.
ALTER TABLE "Store" ADD COLUMN "telegramSupportUsername" TEXT;
