CREATE TABLE "MealBook" (
    "userId" TEXT NOT NULL PRIMARY KEY,
    "meals" JSONB NOT NULL,
    "history" JSONB NOT NULL,
    CONSTRAINT "MealBook_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
