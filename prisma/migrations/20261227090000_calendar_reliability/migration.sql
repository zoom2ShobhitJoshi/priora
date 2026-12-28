-- AlterTable
ALTER TABLE "CalendarConnection" ADD COLUMN "syncedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "CalendarLink" ADD COLUMN "sent" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "eventDeleted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "refusedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "CalendarFailure" (
    "userId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "times" INTEGER NOT NULL DEFAULT 1,
    "firstAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CalendarFailure_pkey" PRIMARY KEY ("userId","reason")
);

-- AddForeignKey
ALTER TABLE "CalendarFailure" ADD CONSTRAINT "CalendarFailure_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
