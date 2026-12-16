import multer from "multer";
import path from "node:path";
import { randomUUID, createHash } from "node:crypto";
import { mkdir, writeFile, unlink } from "node:fs/promises";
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

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// 1. Configure Multer.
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

// 2. Validate and store uploaded document.
const validateAndStoreDocument = async (req, res, next) => {
  let absolutePath = null;

  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please upload a document.",
      });
    }

    const { organizationId } = req.params;

    if (!UUID_REGEX.test(organizationId || "")) {
      return res.status(400).json({
        success: false,
        message: "A valid organization ID is required.",
      });
    }

    const extension = path.extname(req.file.originalname).toLowerCase();
    const allowedFile = ALLOWED_FILES[extension];
    const buffer = req.file.buffer;

    if (!allowedFile || !Buffer.isBuffer(buffer)) {
      return res.status(400).json({
        success: false,
        message: "Invalid document upload.",
      });
    }

    // 3. Generate SHA-256 checksum.
    const checksum = createHash("sha256")
      .update(buffer)
      .digest("hex");

    // 4. Validate PDF signature.
    if (extension === ".pdf") {
      const detectedType = await fileTypeFromBuffer(buffer);

      if (detectedType?.mime !== "application/pdf") {
        return res.status(400).json({
          success: false,
          message: "The uploaded file is not a valid PDF.",
        });
      }
    }

    // 5. Validate DOCX ZIP signature.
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

    // 6. Validate TXT UTF-8 content.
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

    // 7. Generate a unique storage filename.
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

    absolutePath = path.join(uploadDirectory, filename);

    await writeFile(absolutePath, buffer, {
      flag: "wx",
      mode: 0o600,
    });

    // 8. Attach verified metadata to request.
    req.uploadedDocument = {
      originalFilename: path.basename(req.file.originalname),
      storageKey: `${organizationId}/${filename}`,
      absolutePath,
      mimeType: allowedFile.mimeType,
      fileType: allowedFile.fileType,
      fileSizeBytes: buffer.length,
      checksum,
    };

    // 9. Release unnecessary memory.
    req.file.buffer = null;

    next();
  } catch (error) {
    // Remove stored file if an error occurs after writing it.
    if (absolutePath) {
      await unlink(absolutePath).catch((cleanupError) => {
        if (cleanupError.code !== "ENOENT") {
          console.error(
            "Failed to clean uploaded file:",
            cleanupError.message
          );
        }
      });
    }

    next(error);
  }
};

// 10. Handle Multer errors.
const handleUpload = (req, res, next) => {
  upload.single("document")(req, res, (error) => {
    if (!error) {
      return next();
    }

    if (error instanceof multer.MulterError) {
      const messages = {
        LIMIT_FILE_SIZE: "File size cannot exceed 10 MB.",
        LIMIT_FILE_COUNT: "Only one document can be uploaded at a time.",
        LIMIT_UNEXPECTED_FILE: "Unexpected upload field. Use 'document'.",
      };

      return res.status(400).json({
        success: false,
        message: messages[error.code] || "Document upload failed.",
      });
    }

    return res.status(400).json({
      success: false,
      message: error.message || "Invalid document upload.",
    });
  });
};

export const knowledgeBaseUpload = [
  handleUpload,
  validateAndStoreDocument,
];