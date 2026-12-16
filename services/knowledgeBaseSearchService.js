
import prisma from "../config/prisma.js";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const EMBEDDING_DIMENSIONS = 384;
const DEFAULT_MIN_SIMILARITY = 0.10;
const CANDIDATE_MULTIPLIER = 3;

const normalizeContent = (content) =>
  content
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

const searchKnowledgeBase = async ({
  organizationId,
  queryEmbedding,
  limit = 5,
  minSimilarity = DEFAULT_MIN_SIMILARITY,
}) => {
  // Validate organization ID.
  if (!UUID_REGEX.test(organizationId || "")) {
    throw new Error("A valid organization ID is required.");
  }

  // Validate embedding.
  if (
    !Array.isArray(queryEmbedding) ||
    queryEmbedding.length !== EMBEDDING_DIMENSIONS ||
    queryEmbedding.some(
      (value) => typeof value !== "number" || !Number.isFinite(value)
    )
  ) {
    throw new Error("A valid 384-dimensional query embedding is required.");
  }

  // Validate result limit.
  if (!Number.isInteger(limit) || limit < 1 || limit > 20) {
    throw new Error("Search limit must be between 1 and 20.");
  }

  // Validate similarity threshold.
  if (
    typeof minSimilarity !== "number" ||
    !Number.isFinite(minSimilarity) ||
    minSimilarity < -1 ||
    minSimilarity > 1
  ) {
    throw new Error("Similarity threshold must be between -1 and 1.");
  }

  const vector = `[${queryEmbedding.join(",")}]`;

  // Fetch additional candidates to allow deduplication.
  const candidateLimit = Math.min(
    limit * CANDIDATE_MULTIPLIER,
    60
  );

  const candidates = await prisma.$queryRaw`
    SELECT
      c.id,
      c."documentId",
      c.content,
      c."chunkIndex",
      c.metadata,
      d.name AS "documentName",
      1 - (c.embedding <=> ${vector}::vector) AS similarity

    FROM document_chunks AS c

    INNER JOIN knowledge_base_documents AS d
      ON d.id = c."documentId"
      AND d."organizationId" = c."organizationId"

    WHERE
      c."organizationId" = ${organizationId}::uuid
      AND d.status = 'COMPLETED'
      AND (
        1 - (c.embedding <=> ${vector}::vector)
      ) >= ${minSimilarity}

    ORDER BY
      c.embedding <=> ${vector}::vector ASC

    LIMIT ${candidateLimit}
  `;

  // Remove exact duplicate content while preserving relevance order.
  const seenContent = new Set();

  const uniqueResults = candidates.filter((result) => {
    const normalizedContent = normalizeContent(result.content);

    if (!normalizedContent || seenContent.has(normalizedContent)) {
      return false;
    }

    seenContent.add(normalizedContent);
    return true;
  });

  // Return the requested number of unique results.
  return uniqueResults.slice(0, limit);
};

export default { searchKnowledgeBase };
