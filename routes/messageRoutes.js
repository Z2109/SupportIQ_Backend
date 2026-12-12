
import express from "express";

import authMiddleware from "../middleware/authMiddleware.js";
import authorizePermission from "../middleware/authorizePermission.js";
import validateMiddleware from "../middleware/validateMiddleware.js";

import { createMessageSchema, updateMessageSchema } from "../validators/messageValidator.js";

import {
  createTicketMessage,
  deleteTicketMessage,
  getTicketMessages,
  updateTicketMessage,
} from "../controllers/messageController.js";

const router = express.Router();

// All message routes require authentication
router.use(authMiddleware);

// ============================================
// CREATE TICKET MESSAGE
// ============================================

router.post(
  "/tickets/:ticketId/messages",
  validateMiddleware(createMessageSchema),
  authorizePermission("message:create"),
  createTicketMessage
);

// ============================================
// GET TICKET CONVERSATION
// ============================================

router.get(
  "/tickets/:ticketId/messages",
  authorizePermission("message:read"),
  getTicketMessages
);

// UPDATE TICKET MESSAGE
router.patch(
  "/tickets/:ticketId/messages/:messageId",
  validateMiddleware(updateMessageSchema),
  authorizePermission("message:update"),
  updateTicketMessage
);

// DELETE TICKET MESSAGE
router.delete(
  "/tickets/:ticketId/messages/:messageId",
  authorizePermission("message:delete"),
  deleteTicketMessage
);

export default router;
