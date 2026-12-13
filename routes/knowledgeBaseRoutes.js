
import express from "express";

import authMiddleware from "../middleware/authMiddleware.js";
import authorizePermission from "../middleware/authorizePermission.js";
import { knowledgeBaseUpload } from "../middleware/knowledgeBaseUpload.js";

import {
  uploadDocument,
  processKnowledgeBaseDocument,
} from "../controllers/knowledgeBaseController.js";

const router = express.Router();

console.log("Knowledge Base router loaded");

// Protect all Knowledge Base routes.
router.use(authMiddleware);

// Upload a document.
router.post(
  "/organizations/:organizationId/documents",
  authorizePermission("knowledge-base:create"),
  ...knowledgeBaseUpload,
  uploadDocument
);

// Process an uploaded document.
router.post(
  "/organizations/:organizationId/documents/:documentId/process",
  authorizePermission("knowledge-base:create"),
  processKnowledgeBaseDocument
);

console.log(
  "Registered Knowledge Base endpoints:",
  router.stack
    .filter((layer) => layer.route)
    .map((layer) => ({
      path: layer.route.path,
      methods: Object.keys(layer.route.methods),
    }))
);

export default router;
