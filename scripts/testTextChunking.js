
import textChunkingService from "../services/textChunkingService.js";

const sampleText = `
SupportIQ is an AI-powered customer support platform.

It helps support teams manage customer tickets, conversations,
and organizational knowledge.

The knowledge base allows organizations to upload documents.
These documents are processed and converted into embeddings.

When customers ask questions, the system retrieves relevant
information from the knowledge base.

The AI assistant uses the retrieved information to generate
context-aware responses.
`;

const testChunking = () => {
  try {
    const chunks = textChunkingService.splitIntoChunks(
      sampleText,
      200,
      40
    );

    console.log("Text chunking successful!");
    console.log("Total chunks:", chunks.length);

    chunks.forEach((chunk) => {
      console.log("\nChunk:", chunk.chunkIndex);
      console.log("Characters:", chunk.characterCount);
      console.log("Content:", chunk.content);
    });
  } catch (error) {
    console.error("Chunking test failed:", error.message);
    process.exitCode = 1;
  }
};

testChunking();
