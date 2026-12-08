-- The server now runs on Tashkent time (TZ in the Dockerfile), so an attendance day is Tashkent midnight. Days recorded
-- while it ran on UTC sit at UTC midnight, five hours later; move them so that they are still found as the same day.
-- Days recorded on Tashkent time are not at 00:00 UTC and stay as they are.
UPDATE "Attendance" SET "date" = "date" - interval '5 hours' WHERE "date"::time = '00:00:00';
