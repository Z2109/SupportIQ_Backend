
import multer from "multer";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { fileTypeFromBuffer } from "file-type";

const MAX_FILE_SIZE = 10 * 1024 * 1024;

const ALLOWED_FILES = {
  ".pdf": {
    mimeType: "application/pdf",
    fileType: "PDF",
  },
  ".docx": {
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    fileType: "DOCX",
  },
  ".txt": {
    mimeType: "text/plain",
    fileType: "TXT",
  },
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1,
  },
  fileFilter: (req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    const allowedFile = ALLOWED_FILES[extension];

    if (!allowedFile || file.mimetype !== allowedFile.mimeType) {
      return callback(
        new Error("Only valid PDF, DOCX and TXT files are allowed.")
      );
    }

    callback(null, true);
  },
});

const validateAndStoreDocument = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please upload a document.",
      });
    }

    const { organizationId } = req.params;

    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    if (!uuidRegex.test(organizationId || "")) {
      return res.status(400).json({
        success: false,
        message: "A valid organization ID is required.",
      });
    }

    const extension = path.extname(req.file.originalname).toLowerCase();
    const allowedFile = ALLOWED_FILES[extension];
    const buffer = req.file.buffer;

    // Verify actual PDF signature.
    if (extension === ".pdf") {
      const detectedType = await fileTypeFromBuffer(buffer);

      if (detectedType?.mime !== "application/pdf") {
        return res.status(400).json({
          success: false,
          message: "The uploaded file is not a valid PDF.",
        });
      }
    }

    // DOCX files are ZIP-based Office documents.
    // Their internal structure will also be checked during extraction.
    if (extension === ".docx") {
      const isZip =
        buffer.length >= 4 &&
        buffer[0] === 0x50 &&
        buffer[1] === 0x4b &&
        [0x03, 0x05, 0x07].includes(buffer[2]) &&
        [0x04, 0x06, 0x08].includes(buffer[3]);

      if (!isZip) {
        return res.status(400).json({
          success: false,
          message: "The uploaded file is not a valid DOCX archive.",
        });
      }
    }

    // Verify TXT content is valid UTF-8 without binary null bytes.
    if (extension === ".txt") {
      try {
        const text = new TextDecoder("utf-8", {
          fatal: true,
        }).decode(buffer);

        if (text.includes("\0")) {
          throw new Error("Binary content detected.");
        }
      } catch {
        return res.status(400).json({
          success: false,
          message: "The uploaded TXT file must contain valid UTF-8 text.",
        });
      }
    }

    const filename = `${randomUUID()}${extension}`;

    const uploadDirectory = path.resolve(
      process.cwd(),
      "uploads",
      "knowledge-base",
      organizationId
    );

    await mkdir(uploadDirectory, {
      recursive: true,
    });

    const absolutePath = path.join(uploadDirectory, filename);

    await writeFile(absolutePath, buffer, {
      flag: "wx",
      mode: 0o600,
    });

    // Pass verified file metadata to the controller.
    req.uploadedDocument = {
      originalFilename: path.basename(req.file.originalname),
      storageKey: `${organizationId}/${filename}`,
      absolutePath,
      mimeType: allowedFile.mimeType,
      fileType: allowedFile.fileType,
      fileSizeBytes: buffer.length,
    };

    // Do not retain the in-memory buffer unnecessarily.
    req.file.buffer = null;

    next();
  } catch (error) {
    next(error);
  }
};

export const knowledgeBaseUpload = [
  upload.single("document"),
  validateAndStoreDocument,
];

