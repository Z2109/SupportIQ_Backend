
import { pipeline } from "@huggingface/transformers";

import prisma from "../config/prisma.js";

const MODEL = "onnx-community/all-MiniLM-L6-v2-ONNX";

let extractorPromise = null;

const getExtractor = async () => {
  if (!extractorPromise) {
    extractorPromise = pipeline("feature-extraction", MODEL)
      .catch((error) => {
        extractorPromise = null;
        throw error;
      });
  }

  return extractorPromise;
};

const generateEmbeddings = async (texts) => {
  if (!Array.isArray(texts) || texts.length === 0) {
    throw new Error("At least one text is required");
  }

  if (
    texts.some(
      (text) => typeof text !== "string" || !text.trim()
    )
  ) {
    throw new Error("All inputs must be non-empty strings");
  }

  try {
    const extractor = await getExtractor();

    const embeddings = await Promise.all(
      texts.map(async (text) => {
        const output = await extractor(text, {
          pooling: "mean",
          normalize: true,
        });

        return Array.from(output.data);
      })
    );

    return embeddings;
  } catch (error) {
    console.error("Local embedding error:", error.message);
    throw new Error("Failed to generate local embeddings");
  }
};



export default { generateEmbeddings };
