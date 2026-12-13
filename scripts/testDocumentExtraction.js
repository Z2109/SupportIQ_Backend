
import prisma from "../config/prisma.js";
import documentExtractionService from "../services/documentExtractionService.js";

const testDocumentExtraction = async () => {
  try {
    const document = await prisma.knowledgeBaseDocument.findUnique({
      where: {
        id: "f5caacf2-8f74-46a1-b002-7bfd16a63e32",
      },
    });

    if (!document) {
      throw new Error("Uploaded document not found.");
    }

    const extractedText =
      await documentExtractionService.extractDocumentText({
        organizationId: document.organizationId,
        storageKey: document.storageKey,
        fileType: document.fileType,
      });

    console.log("\nDocument extraction successful!");
    console.log("Filename:", document.originalFilename);
    console.log("Extracted characters:", extractedText.length);
    console.log("\nExtracted text preview:\n");
    console.log(extractedText.slice(0, 1500));
  } catch (error) {
    console.error("Extraction test failed:", error.message);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
};

testDocumentExtraction();
