import { randomUUID } from "node:crypto";

import prisma from "../config/prisma.js";
import documentExtractionService from "./documentExtractionService.js";
import textChunkingService from "./textChunkingService.js";
import embeddingService from "./embeddingService.js";

const EMBEDDING_DIMENSIONS = 384;
const EMBEDDING_BATCH_SIZE = 32;

const processDocument = async ({ documentId, organizationId }) => {
  let processingStarted = false;
  const processingStartedAt = new Date();

  try {
    // 1. Atomically claim an uploaded or failed document.
    const claim = await prisma.knowledgeBaseDocument.updateMany({
      where: {
        id: documentId,
        organizationId,
        status: {
          in: ["UPLOADED", "FAILED"],
        },
      },
      data: {
        status: "PROCESSING",
        processingError: null,
        processingStartedAt,
      },
    });

    if (claim.count === 0) {
      const existingDocument =
        await prisma.knowledgeBaseDocument.findFirst({
          where: {
            id: documentId,
            organizationId,
          },
          select: {
            id: true,
            status: true,
          },
        });

      if (!existingDocument) {
        throw new Error("Document not found in this organization.");
      }

      throw new Error(
        `Document cannot be processed from status: ${existingDocument.status}`
      );
    }

    processingStarted = true;

    // 2. Fetch document metadata.
    const document = await prisma.knowledgeBaseDocument.findFirst({
      where: {
        id: documentId,
        organizationId,
      },
    });

    if (!document) {
      throw new Error("Document not found.");
    }

    // 3. Extract document text.
    const extractedText =
      await documentExtractionService.extractDocumentText({
        organizationId,
        storageKey: document.storageKey,
        fileType: document.fileType,
      });

    // 4. Generate text chunks.
    const chunks = textChunkingService.splitIntoChunks(extractedText);

    if (chunks.length === 0) {
      throw new Error("No text chunks were generated.");
    }

    console.log(`Generated ${chunks.length} chunks.`);

    // 5. Generate embeddings in batches.
    const chunksWithEmbeddings = [];

    for (
      let start = 0;
      start < chunks.length;
      start += EMBEDDING_BATCH_SIZE
    ) {
      const batch = chunks.slice(start, start + EMBEDDING_BATCH_SIZE);

      const embeddings = await embeddingService.generateEmbeddings(
        batch.map((chunk) => chunk.content)
      );

      if (
        !Array.isArray(embeddings) ||
        embeddings.length !== batch.length
      ) {
        throw new Error("Invalid embedding response.");
      }

      for (let index = 0; index < batch.length; index++) {
        const embedding = embeddings[index];

        if (
          !Array.isArray(embedding) ||
          embedding.length !== EMBEDDING_DIMENSIONS ||
          !embedding.every(Number.isFinite)
        ) {
          throw new Error(
            `Invalid embedding dimensions for chunk ${batch[index].chunkIndex}.`
          );
        }

        chunksWithEmbeddings.push({
          ...batch[index],
          embedding,
        });
      }

      console.log(
        `Embedded ${Math.min(
          start + batch.length,
          chunks.length
        )} / ${chunks.length} chunks`
      );
    }

    // 6. Replace old chunks and complete processing atomically.
    await prisma.$transaction(
      async (tx) => {
        await tx.documentChunk.deleteMany({
          where: {
            documentId,
            organizationId,
          },
        });

        for (const chunk of chunksWithEmbeddings) {
          const chunkId = randomUUID();
          const vector = `[${chunk.embedding.join(",")}]`;

          await tx.$executeRaw`
            INSERT INTO document_chunks (
              id,
              "documentId",
              "organizationId",
              content,
              "chunkIndex",
              embedding
            )
            VALUES (
              ${chunkId}::uuid,
              ${documentId}::uuid,
              ${organizationId}::uuid,
              ${chunk.content},
              ${chunk.chunkIndex},
              ${vector}::vector
            )
          `;
        }

        // 7. Complete only if this worker still owns processing.
        const completed = await tx.knowledgeBaseDocument.updateMany({
          where: {
            id: documentId,
            organizationId,
            status: "PROCESSING",
            processingStartedAt,
          },
          data: {
            status: "COMPLETED",
            processedAt: new Date(),
            processingError: null,
            processingStartedAt: null,
          },
        });

        if (completed.count !== 1) {
          throw new Error(
            "Processing ownership was lost. Document completion was cancelled."
          );
        }
      },
      {
        maxWait: 10000,
        timeout: 60000,
      }
    );

    console.log("Knowledge Base document processed successfully.");

    return {
      documentId,
      status: "COMPLETED",
      totalChunks: chunks.length,
      extractedCharacters: extractedText.length,
    };
  } catch (error) {
    console.error("Knowledge Base processing failed:", error);

    // 8. Mark as failed only if this worker still owns processing.
    if (processingStarted) {
      await prisma.knowledgeBaseDocument
        .updateMany({
          where: {
            id: documentId,
            organizationId,
            status: "PROCESSING",
            processingStartedAt,
          },
          data: {
            status: "FAILED",
            processingError: error.message.slice(0, 2000),
            processingStartedAt: null,
          },
        })
        .catch((updateError) => {
          console.error(
            "Failed to update document status:",
            updateError.message
          );
        });
    }

    throw error;
  }
};

export default {
  processDocument,
};