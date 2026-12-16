
import express from "express";

import authMiddleware from "../middleware/authMiddleware.js";
import authorizePermission from "../middleware/authorizePermission.js";
import { knowledgeBaseUpload } from "../middleware/knowledgeBaseUpload.js";

import knowledgeBaseSearchController from "../controllers/knowledgeBaseSearchController.js";

import {
  uploadDocument,
  processKnowledgeBaseDocument,
  getKnowledgeBaseDocuments,
  getKnowledgeBaseDocument,
  deleteKnowledgeBaseDocument,
} from "../controllers/knowledgeBaseController.js";

const router = express.Router();

// Protect all Knowledge Base routes.
router.use(authMiddleware);

// Upload a document.
router.post(
  "/organizations/:organizationId/documents",
  authorizePermission("knowledge-base:create"),
  ...knowledgeBaseUpload,
  uploadDocument
);

// Process a document.
router.post(
  "/organizations/:organizationId/documents/:documentId/process",
  authorizePermission("knowledge-base:create"),
  processKnowledgeBaseDocument
);

// List organization documents.
router.get(
  "/organizations/:organizationId/documents",
  authorizePermission("knowledge-base:read"),
  getKnowledgeBaseDocuments
);

// Get document details.
router.get(
  "/organizations/:organizationId/documents/:documentId",
  authorizePermission("knowledge-base:read"),
  getKnowledgeBaseDocument
);

// Delete a document.
router.delete(
  "/organizations/:organizationId/documents/:documentId",
  authorizePermission("knowledge-base:delete"),
  deleteKnowledgeBaseDocument
);

// Semantic search.
router.post(
  "/organizations/:organizationId/search",
  authorizePermission("knowledge-base:read"),
  knowledgeBaseSearchController.searchKnowledgeBase
);

// RAG answer generation.
router.post(
  "/organizations/:organizationId/ask",
  authorizePermission("knowledge-base:read"),
  knowledgeBaseSearchController.askKnowledgeBase
);

export default router;
