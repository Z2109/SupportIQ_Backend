-- CreateTable
CREATE TABLE "ticket_ai_applications" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "ticketId" UUID NOT NULL,
    "analysisId" UUID NOT NULL,
    "appliedById" UUID NOT NULL,
    "previousPriority" "TicketPriority",
    "newPriority" "TicketPriority",
    "previousCategory" TEXT,
    "newCategory" TEXT,
    "appliedFields" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ticket_ai_applications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ticket_ai_applications_organizationId_createdAt_idx" ON "ticket_ai_applications"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "ticket_ai_applications_ticketId_createdAt_idx" ON "ticket_ai_applications"("ticketId", "createdAt");

-- CreateIndex
CREATE INDEX "ticket_ai_applications_appliedById_idx" ON "ticket_ai_applications"("appliedById");

-- AddForeignKey
ALTER TABLE "ticket_ai_applications" ADD CONSTRAINT "ticket_ai_applications_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_ai_applications" ADD CONSTRAINT "ticket_ai_applications_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_ai_applications" ADD CONSTRAINT "ticket_ai_applications_analysisId_fkey" FOREIGN KEY ("analysisId") REFERENCES "ticket_ai_analyses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_ai_applications" ADD CONSTRAINT "ticket_ai_applications_appliedById_fkey" FOREIGN KEY ("appliedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
