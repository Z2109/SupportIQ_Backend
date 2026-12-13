
const DEFAULT_CHUNK_SIZE = 1000;
const DEFAULT_CHUNK_OVERLAP = 150;


const getOverlapText = (text, overlap) => {
  if (overlap === 0) return "";

  const tail = text.slice(-overlap);
  const firstWhitespace = tail.search(/\s/);

  if (firstWhitespace === -1) {
    return "";
  }

  return tail.slice(firstWhitespace + 1).trim();
};


const splitIntoChunks = (
  text,
  chunkSize = DEFAULT_CHUNK_SIZE,
  overlap = DEFAULT_CHUNK_OVERLAP
) => {
  if (typeof text !== "string" || !text.trim()) {
    throw new Error("Valid document text is required.");
  }

  if (
    !Number.isInteger(chunkSize) ||
    !Number.isInteger(overlap) ||
    chunkSize <= 0 ||
    overlap < 0 ||
    overlap >= chunkSize
  ) {
    throw new Error("Invalid chunk size or overlap.");
  }

  const normalizedText = text
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .trim();

  const paragraphs = normalizedText
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

  const chunks = [];
  let currentChunk = "";

  const addChunk = (value) => {
    const cleaned = value.trim();

    if (cleaned) {
      chunks.push(cleaned);
    }
  };

  for (const paragraph of paragraphs) {
    // Split exceptionally long paragraphs into smaller pieces.
    if (paragraph.length > chunkSize) {
      if (currentChunk) {
        addChunk(currentChunk);
        currentChunk = "";
      }

      let start = 0;

      while (start < paragraph.length) {
        const end = Math.min(start + chunkSize, paragraph.length);
        addChunk(paragraph.slice(start, end));

        if (end === paragraph.length) break;

        
while (start < paragraph.length) {
  const end = Math.min(start + chunkSize, paragraph.length);

  addChunk(paragraph.slice(start, end));

  if (end === paragraph.length) break;

  const proposedStart = end - overlap;
  const nextWhitespace = paragraph.indexOf(" ", proposedStart);

  start =
    nextWhitespace === -1
      ? proposedStart
      : nextWhitespace + 1;
}

      }

      continue;
    }

    const candidate = currentChunk
      ? `${currentChunk}\n\n${paragraph}`
      : paragraph;

    if (candidate.length <= chunkSize) {
      currentChunk = candidate;
      continue;
    }

    addChunk(currentChunk);

    const overlapText = getOverlapText(currentChunk, overlap);
    currentChunk = overlapText
      ? `${overlapText}\n\n${paragraph}`
      : paragraph;
  }

  addChunk(currentChunk);

  return chunks.map((content, index) => ({
    chunkIndex: index,
    content,
    characterCount: content.length,
  }));
};

export default {
  splitIntoChunks,
};
