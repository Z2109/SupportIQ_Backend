
import prisma from "../config/prisma.js";
import knowledgeBaseProcessingService from "../services/knowledgeBaseProcessingService.js";

const DOCUMENT_ID = "f5caacf2-8f74-46a1-b002-7bfd16a63e32";
const ORGANIZATION_ID = "01608380-5c30-4889-be9a-5e43fcded917";

const testProcessing = async () => {
  try {
    console.log("Starting Knowledge Base processing test...");

    const result =
      await knowledgeBaseProcessingService.processDocument({
        documentId: DOCUMENT_ID,
        organizationId: ORGANIZATION_ID,
      });

    console.log("\nProcessing successful!");
    console.log(JSON.stringify(result, null, 2));

    const chunks = await prisma.documentChunk.findMany({
      where: {
        documentId: DOCUMENT_ID,
        organizationId: ORGANIZATION_ID,
      },
      select: {
        id: true,
        chunkIndex: true,
        content: true,
      },
      orderBy: {
        chunkIndex: "asc",
      },
    });

    console.log("\nStored chunks:", chunks.length);

    chunks.forEach((chunk) => {
      console.log(`\nChunk ${chunk.chunkIndex}:`);
      console.log(chunk.content.slice(0, 300));
    });

  } catch (error) {
    console.error("\nProcessing test failed:", error.message);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
};

testProcessing();
