
import knowledgeBaseProcessingService from "../services/knowledgeBaseProcessingService.js";
import prisma from "../config/prisma.js";

import path from "node:path";
import { unlink } from "node:fs/promises";

const DOCUMENT_STATUSES = [
  "UPLOADED",
  "PROCESSING",
  "COMPLETED",
  "FAILED",
];

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Safely resolve a stored document path.
const getSafeDocumentPath = (storageKey, organizationId) => {
  const filenameRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(pdf|docx|txt)$/i;

  if (!UUID_REGEX.test(organizationId || "")) {
    throw new Error("Invalid organization ID.");
  }

  const parts = storageKey?.split("/");

  if (
    !parts ||
    parts.length !== 2 ||
    parts[0] !== organizationId ||
    !filenameRegex.test(parts[1])
  ) {
    throw new Error("Invalid document storage key.");
  }

  const storageRoot = path.resolve(
    process.cwd(),
    "uploads",
    "knowledge-base"
  );

  const absolutePath = path.resolve(storageRoot, ...parts);

  if (!absolutePath.startsWith(storageRoot + path.sep)) {
    throw new Error("Invalid document storage path.");
  }

  return absolutePath;
};

// Upload document.

// Upload document with organization-level duplicate detection.
const uploadDocument = async (req, res) => {
  const uploadedFilePath = req.uploadedDocument?.absolutePath;

  try {
    const { organizationId } = req.params;
    const document = req.uploadedDocument;

    if (!document) {
      return res.status(400).json({
        success: false,
        message: "Document upload information is missing.",
      });
    }

    if (!document.checksum) {
      return res.status(400).json({
        success: false,
        message: "Document checksum is missing.",
      });
    }

    const organization = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true },
    });

    if (!organization) {
      if (uploadedFilePath) {
        await unlink(uploadedFilePath).catch(() => {});
      }

      return res.status(404).json({
        success: false,
        message: "Organization not found.",
      });
    }

    // Check whether this organization already has the same file.
    const existingDocument =
      await prisma.knowledgeBaseDocument.findFirst({
        where: {
          organizationId,
          checksum: document.checksum,
        },
        select: {
          id: true,
          originalFilename: true,
          status: true,
        },
      });

    if (existingDocument) {
      if (uploadedFilePath) {
        await unlink(uploadedFilePath).catch((error) => {
          console.error(
            "Duplicate file cleanup failed:",
            error.message
          );
        });
      }

      return res.status(409).json({
        success: false,
        message: "This document has already been uploaded to this organization.",
        data: {
          existingDocumentId: existingDocument.id,
          originalFilename: existingDocument.originalFilename,
          status: existingDocument.status,
        },
      });
    }

    const savedDocument = await prisma.knowledgeBaseDocument.create({
      data: {
        organizationId,
        name: document.originalFilename,
        originalFilename: document.originalFilename,
        storageKey: document.storageKey,
        mimeType: document.mimeType,
        fileType: document.fileType,
        fileSizeBytes: document.fileSizeBytes,
        checksum: document.checksum,
      },
      select: {
        id: true,
        organizationId: true,
        name: true,
        originalFilename: true,
        mimeType: true,
        fileType: true,
        fileSizeBytes: true,
        status: true,
        createdAt: true,
      },
    });

    return res.status(201).json({
      success: true,
      message: "Document uploaded successfully.",
      data: savedDocument,
    });
  } catch (error) {
    console.error("Knowledge Base upload error:", error);

    // Handle concurrent duplicate uploads protected by the DB constraint.
    if (error.code === "P2002" && req.uploadedDocument?.checksum) {
      const existingDocument =
        await prisma.knowledgeBaseDocument.findFirst({
          where: {
            organizationId: req.params.organizationId,
            checksum: req.uploadedDocument.checksum,
          },
          select: {
            id: true,
            originalFilename: true,
            status: true,
          },
        }).catch(() => null);

      if (existingDocument) {
        if (uploadedFilePath) {
          await unlink(uploadedFilePath).catch((cleanupError) => {
            console.error(
              "Duplicate file cleanup failed:",
              cleanupError.message
            );
          });
        }

        return res.status(409).json({
          success: false,
          message: "This document has already been uploaded to this organization.",
          data: {
            existingDocumentId: existingDocument.id,
            originalFilename: existingDocument.originalFilename,
            status: existingDocument.status,
          },
        });
      }
    }

    if (uploadedFilePath) {
      await unlink(uploadedFilePath).catch((cleanupError) => {
        console.error(
          "Uploaded file cleanup failed:",
          cleanupError.message
        );
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to upload document.",
    });
  }
};


// Process document.
const processKnowledgeBaseDocument = async (req, res) => {
  try {
    const { organizationId, documentId } = req.params;

    const document = await prisma.knowledgeBaseDocument.findFirst({
      where: {
        id: documentId,
        organizationId,
      },
      select: {
        id: true,
        name: true,
        status: true,
      },
    });

    if (!document) {
      return res.status(404).json({
        success: false,
        message: "Document not found in this organization.",
      });
    }

    if (document.status === "PROCESSING") {
      return res.status(409).json({
        success: false,
        message: "This document is already being processed.",
      });
    }

    if (document.status === "COMPLETED") {
      return res.status(409).json({
        success: false,
        message: "This document has already been processed.",
      });
    }

    const result =
      await knowledgeBaseProcessingService.processDocument({
        documentId,
        organizationId,
      });

    return res.status(200).json({
      success: true,
      message: "Knowledge Base document processed successfully.",
      data: result,
    });
  } catch (error) {
    console.error("Knowledge Base document processing error:", error);

    if (
      error.message.includes("cannot be processed from status:")
    ) {
      return res.status(409).json({
        success: false,
        message: error.message,
      });
    }

    if (error.message.includes("Document not found")) {
      return res.status(404).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to process Knowledge Base document.",
    });
  }
};

// GET all organization documents.
const getKnowledgeBaseDocuments = async (req, res) => {
  try {
    const { organizationId } = req.params;

    const page = Number.parseInt(req.query.page, 10) || 1;
    const limit = Number.parseInt(req.query.limit, 10) || 10;
    const search = (req.query.search || "").trim();
    const status = req.query.status;

    if (page < 1 || limit < 1 || limit > 100) {
      return res.status(400).json({
        success: false,
        message: "Page must be positive and limit must be between 1 and 100.",
      });
    }

    if (search.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Search cannot exceed 100 characters.",
      });
    }

    if (status && !DOCUMENT_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid document status.",
      });
    }

    const where = {
      organizationId,
      ...(status && { status }),
      ...(search && {
        OR: [
          {
            name: {
              contains: search,
              mode: "insensitive",
            },
          },
          {
            originalFilename: {
              contains: search,
              mode: "insensitive",
            },
          },
        ],
      }),
    };

    const [documents, totalDocuments] = await prisma.$transaction([
      prisma.knowledgeBaseDocument.findMany({
        where,
        select: {
          id: true,
          name: true,
          originalFilename: true,
          mimeType: true,
          fileType: true,
          fileSizeBytes: true,
          status: true,
          processedAt: true,
          createdAt: true,
          updatedAt: true,
          _count: {
            select: {
              chunks: true,
            },
          },
        },
        orderBy: {
          createdAt: "desc",
        },
        skip: (page - 1) * limit,
        take: limit,
      }),

      prisma.knowledgeBaseDocument.count({ where }),
    ]);

    return res.status(200).json({
      success: true,
      message: "Knowledge Base documents retrieved successfully.",
      data: documents.map(({ _count, ...document }) => ({
        ...document,
        totalChunks: _count.chunks,
      })),
      pagination: {
        currentPage: page,
        limit,
        totalDocuments,
        totalPages: Math.ceil(totalDocuments / limit),
        hasNextPage: page * limit < totalDocuments,
        hasPreviousPage: page > 1,
      },
    });
  } catch (error) {
    console.error("Get Knowledge Base documents error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve Knowledge Base documents.",
    });
  }
};

// GET one document.
const getKnowledgeBaseDocument = async (req, res) => {
  try {
    const { organizationId, documentId } = req.params;

    const document = await prisma.knowledgeBaseDocument.findFirst({
      where: {
        id: documentId,
        organizationId,
      },
      select: {
        id: true,
        organizationId: true,
        name: true,
        originalFilename: true,
        mimeType: true,
        fileType: true,
        fileSizeBytes: true,
        status: true,
        processedAt: true,
        processingError: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: {
            chunks: true,
          },
        },
      },
    });

    if (!document) {
      return res.status(404).json({
        success: false,
        message: "Document not found in this organization.",
      });
    }

    const { _count, ...documentData } = document;

    return res.status(200).json({
      success: true,
      message: "Document details retrieved successfully.",
      data: {
        ...documentData,
        totalChunks: _count.chunks,
      },
    });
  } catch (error) {
    console.error("Get Knowledge Base document error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve document details.",
    });
  }
};

// DELETE a document.
const deleteKnowledgeBaseDocument = async (req, res) => {
  try {
    const { organizationId, documentId } = req.params;

    const document = await prisma.knowledgeBaseDocument.findFirst({
      where: {
        id: documentId,
        organizationId,
      },
      select: {
        id: true,
        status: true,
        storageKey: true,
      },
    });

    if (!document) {
      return res.status(404).json({
        success: false,
        message: "Document not found in this organization.",
      });
    }

    if (document.status === "PROCESSING") {
      return res.status(409).json({
        success: false,
        message: "Cannot delete a document while it is being processed.",
      });
    }

    const absolutePath = getSafeDocumentPath(
      document.storageKey,
      organizationId
    );

    // Atomically prevent deletion if processing has started.
    const deletion = await prisma.knowledgeBaseDocument.deleteMany({
      where: {
        id: documentId,
        organizationId,
        status: {
          in: ["UPLOADED", "FAILED", "COMPLETED"],
        },
      },
    });

    if (deletion.count === 0) {
      return res.status(409).json({
        success: false,
        message: "Document state changed. Please try again.",
      });
    }

    // Database cascade deletes associated chunks.
    // Remove the physical file after successful database deletion.
    try {
      await unlink(absolutePath);
    } catch (fileError) {
      if (fileError.code !== "ENOENT") {
        console.error(
          "Document file cleanup failed:",
          fileError.message
        );
      }
    }

    return res.status(200).json({
      success: true,
      message: "Knowledge Base document deleted successfully.",
    });
  } catch (error) {
    console.error("Delete Knowledge Base document error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete Knowledge Base document.",
    });
  }
};

export {
  uploadDocument,
  processKnowledgeBaseDocument,
  getKnowledgeBaseDocuments,
  getKnowledgeBaseDocument,
  deleteKnowledgeBaseDocument,
};
