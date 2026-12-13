
import path from "node:path";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const pdf = require("pdf-parse");
import mammoth from "mammoth";

const UPLOAD_DIRECTORY = path.resolve(
  process.cwd(),
  "uploads",
  "knowledge-base"
);

const MAX_EXTRACTED_TEXT_LENGTH = 2_000_000;

const getSafeDocumentPath = (organizationId, storageKey) => {
  // Ensure the document belongs to the requested organization.
  const expectedPrefix = `${organizationId}/`;

  if (
    typeof storageKey !== "string" ||
    !storageKey.startsWith(expectedPrefix)
  ) {
    throw new Error("Invalid document storage key.");
  }

  const absolutePath = path.resolve(
    UPLOAD_DIRECTORY,
    storageKey
  );

  // Prevent path traversal outside the upload directory.
  if (!absolutePath.startsWith(UPLOAD_DIRECTORY + path.sep)) {
    throw new Error("Invalid document path.");
  }

  return absolutePath;
};

const extractDocumentText = async ({
  organizationId,
  storageKey,
  fileType,
}) => {
  try {
    const absolutePath = getSafeDocumentPath(
      organizationId,
      storageKey
    );

    let extractedText = "";

    switch (fileType) {
      case "PDF": {
        const buffer = await readFile(absolutePath);
        const result = await pdf(buffer);

        extractedText = result.text;
        break;
      }

      case "DOCX": {
        const result = await mammoth.extractRawText({
          path: absolutePath,
        });

        extractedText = result.value;
        break;
      }

      case "TXT": {
        extractedText = await readFile(absolutePath, "utf-8");
        break;
      }

      default:
        throw new Error(`Unsupported document type: ${fileType}`);
    }

    // Normalize extracted text.
    extractedText = extractedText
      .replace(/\r\n/g, "\n")
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

    if (!extractedText) {
      throw new Error(
        "No readable text was found in the document."
      );
    }

    if (extractedText.length > MAX_EXTRACTED_TEXT_LENGTH) {
      throw new Error(
        "Extracted document text exceeds the allowed limit."
      );
    }

    return extractedText;
  } catch (error) {
    console.error("Document extraction error:", error.message);
    throw error;
  }
};

export default {
  extractDocumentText,
};
