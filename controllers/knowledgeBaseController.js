import knowledgeBaseProcessingService from "../services/knowledgeBaseProcessingService.js";
import prisma from "../config/prisma.js";
import { unlink } from "node:fs/promises";

const uploadDocument = async (req, res) => {
  let uploadedFilePath = req.uploadedDocument?.absolutePath;

  try {
    const { organizationId } = req.params;
    const document = req.uploadedDocument;

    if (!document) {
      return res.status(400).json({
        success: false,
        message: "Document upload information is missing.",
      });
    }

    // Verify that the organization exists.
    const organization = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true },
    });

    if (!organization) {
      await unlink(uploadedFilePath).catch(() => {});

      return res.status(404).json({
        success: false,
        message: "Organization not found.",
      });
    }

    // Save document metadata in PostgreSQL.
    const savedDocument = await prisma.knowledgeBaseDocument.create({
      data: {
        organizationId,
        name: document.originalFilename,
        originalFilename: document.originalFilename,
        storageKey: document.storageKey,
        mimeType: document.mimeType,
        fileType: document.fileType,
        fileSizeBytes: document.fileSizeBytes,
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

    // Remove the stored file if database insertion fails.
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

const processKnowledgeBaseDocument = async (req, res) => {
  try {
    const { organizationId, documentId } = req.params;

    // 1. Verify that the document belongs to this organization.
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

    // 2. Prevent processing documents in an invalid state.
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

    // 3. Trigger the existing processing pipeline.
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

    // Handle concurrent processing attempts.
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

export { uploadDocument, processKnowledgeBaseDocument };



