-- CreateTable
CREATE TABLE "SpeechFailure" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "screen" TEXT NOT NULL,
    "detail" TEXT,
    "browser" TEXT NOT NULL,
    "homeScreen" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SpeechFailure_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SpeechFailure_userId_createdAt_idx" ON "SpeechFailure"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "SpeechFailure" ADD CONSTRAINT "SpeechFailure_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
