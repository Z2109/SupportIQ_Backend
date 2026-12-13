
import "dotenv/config";
import embeddingService from "../services/embeddingService.js";

const testEmbeddings = async () => {
  try {
    const texts = [
      "How can I reset my account password?",
      "Follow these steps to recover your account access.",
    ];

    const embeddings =
      await embeddingService.generateEmbeddings(texts);

    console.log("Embedding test successful!");
    console.log("Total embeddings:", embeddings.length);
    console.log("Vector dimensions:", embeddings[0].length);
    console.log("First five values:", embeddings[0].slice(0, 5));
  } catch (error) {
    console.error("Embedding test failed:", error.message);
  }
};

testEmbeddings();
