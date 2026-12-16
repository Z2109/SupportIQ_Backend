/*
  Warnings:

  - A unique constraint covering the columns `[organizationId,checksum]` on the table `knowledge_base_documents` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateIndex
CREATE UNIQUE INDEX "knowledge_base_documents_organizationId_checksum_key" ON "knowledge_base_documents"("organizationId", "checksum");
