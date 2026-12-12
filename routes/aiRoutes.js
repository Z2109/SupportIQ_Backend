
import express from "express";

import authMiddleware from "../middleware/authMiddleware.js";
import authorizePermission from "../middleware/authorizePermission.js";

import {
  analyzeTicket,
  applyTicketAIAnalysis,
  getTicketAIAnalyses,
  getTicketAIApplicationHistory,
  sendSuggestedReply,
} from "../controllers/aiController.js";

const router = express.Router();

router.use(authMiddleware);

router.post(
  "/tickets/:ticketId/analyze",
  authorizePermission("ai:analyze"),
  analyzeTicket
);

router.get(
  "/tickets/:ticketId/analyses",
  authorizePermission("ai:analyze"),
  getTicketAIAnalyses
);

router.patch(
  "/tickets/:ticketId/apply-analysis",
  authorizePermission("ticket:update"),
  applyTicketAIAnalysis
);

router.get(
  "/tickets/:ticketId/application-history",
  authorizePermission("ai:analyze"),
  getTicketAIApplicationHistory
);

router.post(
  "/tickets/:ticketId/send-suggested-reply",
  authorizePermission("message:create"),
  sendSuggestedReply
);

export default router;
