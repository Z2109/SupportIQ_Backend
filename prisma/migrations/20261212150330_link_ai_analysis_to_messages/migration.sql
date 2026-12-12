-- AlterTable
ALTER TABLE "ticket_messages" ADD COLUMN     "aiAnalysisId" UUID;

-- AddForeignKey
ALTER TABLE "ticket_messages" ADD CONSTRAINT "ticket_messages_aiAnalysisId_fkey" FOREIGN KEY ("aiAnalysisId") REFERENCES "ticket_ai_analyses"("id") ON DELETE SET NULL ON UPDATE CASCADE;
