-- The former schema retained only addedAt. Past outcomes have no known day.
ALTER TABLE "Item" ADD COLUMN "resolvedOn" TEXT;
