-- CreateEnum
CREATE TYPE "AISentiment" AS ENUM ('POSITIVE', 'NEUTRAL', 'NEGATIVE');

-- CreateTable
CREATE TABLE "ticket_ai_analyses" (
    "id" UUID NOT NULL,
    "ticketId" UUID NOT NULL,
    "suggestedCategory" TEXT NOT NULL,
    "suggestedPriority" "TicketPriority" NOT NULL,
    "sentiment" "AISentiment" NOT NULL,
    "intent" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "suggestedReply" TEXT NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "model" TEXT NOT NULL,
    "analyzedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ticket_ai_analyses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ticket_ai_analyses_ticketId_analyzedAt_idx" ON "ticket_ai_analyses"("ticketId", "analyzedAt");

-- AddForeignKey
ALTER TABLE "ticket_ai_analyses" ADD CONSTRAINT "ticket_ai_analyses_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
