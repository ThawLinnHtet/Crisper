-- Existing records do not distinguish dates entered by users from estimates.
ALTER TABLE "Item"
  ALTER COLUMN "expiresAt" DROP NOT NULL,
  ALTER COLUMN "shelfLifeDays" DROP NOT NULL;
