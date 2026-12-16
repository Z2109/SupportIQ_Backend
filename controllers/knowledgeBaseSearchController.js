
import embeddingService from "../services/embeddingService.js";
import knowledgeBaseSearchService from "../services/knowledgeBaseSearchService.js";
import knowledgeBaseAnswerService from "../services/knowledgeBaseAnswerService.js";

// Shared query validation.
const validateQuery = (query) => {
  if (typeof query !== "string" || !query.trim()) {
    return "A valid search query is required.";
  }

  if (query.trim().length > 2000) {
    return "Search query cannot exceed 2000 characters.";
  }

  return null;
};

// Existing semantic search endpoint.
const searchKnowledgeBase = async (req, res) => {
  try {
    const { organizationId } = req.params;
    const { query, limit = 5 } = req.body;

    const queryError = validateQuery(query);

    if (queryError) {
      return res.status(400).json({
        success: false,
        message: queryError,
      });
    }

    const parsedLimit = Number(limit);

    if (
      !Number.isInteger(parsedLimit) ||
      parsedLimit < 1 ||
      parsedLimit > 20
    ) {
      return res.status(400).json({
        success: false,
        message: "Limit must be an integer between 1 and 20.",
      });
    }

    // Generate question embedding.
    const [queryEmbedding] =
      await embeddingService.generateEmbeddings([query.trim()]);

    // Retrieve relevant chunks.
    const results =
      await knowledgeBaseSearchService.searchKnowledgeBase({
        organizationId,
        queryEmbedding,
        limit: parsedLimit,
      });

    return res.status(200).json({
      success: true,
      message: "Knowledge Base search completed successfully.",
      data: {
        query: query.trim(),
        totalResults: results.length,
        results,
      },
    });
  } catch (error) {
    console.error("Knowledge Base search error:", error);

    if (
      error.message.includes("organization ID") ||
      error.message.includes("embedding") ||
      error.message.includes("Search limit") ||
      error.message.includes("Similarity threshold")
    ) {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to search Knowledge Base.",
    });
  }
};

// New RAG answer-generation endpoint.

const askKnowledgeBase = async (req, res) => {
  try {
    const { organizationId } = req.params;
    const { query, limit = 5 } = req.body;

    // Validate question.
    const queryError = validateQuery(query);

    if (queryError) {
      return res.status(400).json({
        success: false,
        message: queryError,
      });
    }

    // Validate retrieval limit.
    const parsedLimit = Number(limit);

    if (
      !Number.isInteger(parsedLimit) ||
      parsedLimit < 1 ||
      parsedLimit > 20
    ) {
      return res.status(400).json({
        success: false,
        message: "Limit must be an integer between 1 and 20.",
      });
    }

    // Step 1: Generate question embedding.
    const [queryEmbedding] =
      await embeddingService.generateEmbeddings([query.trim()]);

    // Step 2: Retrieve relevant document chunks.
    const chunks =
      await knowledgeBaseSearchService.searchKnowledgeBase({
        organizationId,
        queryEmbedding,
        limit: parsedLimit,
      });

    // Step 3: Handle empty retrieval results.
    if (chunks.length === 0) {
      return res.status(200).json({
        success: true,
        message: "No relevant information found in the Knowledge Base.",
        data: {
          query: query.trim(),
          foundInContext: false,
          answer:
            "The available documents do not contain enough information to answer this question.",
          citationValidation: {
            isValid: true,
            totalCitations: 0,
            validCount: 0,
            invalidCount: 0,
          },
          invalidCitationNumbers: [],
          totalSources: 0,
          sources: [],
        },
      });
    }

    // Step 4: Generate an answer using Groq.
    const aiResult =
      await knowledgeBaseAnswerService.generateKnowledgeBaseAnswer({
        query: query.trim(),
        chunks,
      });

    // Step 5: Prepare only cited source references.
    const sources = chunks
      .map((chunk, index) => ({
        sourceNumber: index + 1,
        documentId: chunk.documentId,
        documentName: chunk.documentName,
        chunkId: chunk.id,
        chunkIndex: chunk.chunkIndex,
        similarity: Number(chunk.similarity),
      }))
      .filter((source) =>
        aiResult.citationNumbers.includes(source.sourceNumber)
      );

    // Step 6: Return answer and validated source references.
    return res.status(200).json({
      success: true,
      message: "Knowledge Base answer generated successfully.",
      data: {
        query: query.trim(),
        foundInContext: aiResult.foundInContext,
        answer: aiResult.answer,
        model: aiResult.model,
        citationValidation: aiResult.citationValidation,
        invalidCitationNumbers: aiResult.invalidCitationNumbers,
        totalSources: sources.length,
        sources,
      },
    });
  } catch (error) {
    console.error("Knowledge Base answer error:", error);

    if (
      error.message.includes("organization ID") ||
      error.message.includes("embedding") ||
      error.message.includes("Search limit") ||
      error.message.includes("Similarity threshold")
    ) {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to generate Knowledge Base answer.",
    });
  }
};


export default {
  searchKnowledgeBase,
  askKnowledgeBase,
};
