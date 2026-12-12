
import express from "express";

// Middlewares
import authMiddleware from "../middleware/authMiddleware.js";
import authorizePermission from "../middleware/authorizePermission.js";
import validateMiddleware from "../middleware/validateMiddleware.js";

// Validators
import {
    createTicketSchema,
} from "../validators/ticketValidator.js";

// Controllers
import {
    createTicket,
    getTickets,
    getSingleTicket,
    updateTicket,
    assignTicket,
    updateTicketStatus,
    deleteTicket,
} from "../controllers/ticketController.js";

const router = express.Router();

// =====================================================
// AUTHENTICATION
// All ticket routes require authentication.
// =====================================================

router.use(authMiddleware);

// =====================================================
// TICKET CREATION
// POST /api/tickets
// Permission: ticket:create
// =====================================================

router.post(
    "/",
    validateMiddleware(createTicketSchema),
    authorizePermission("ticket:create"),
    createTicket
);

// =====================================================
// GET ALL TICKETS
// GET /api/tickets?organizationId=...
// Permission: ticket:read
// =====================================================

router.get(
    "/",
    authorizePermission("ticket:read"),
    getTickets
);

// =====================================================
// GET SINGLE TICKET
// GET /api/tickets/:ticketId?organizationId=...
// Permission: ticket:read
// =====================================================

router.get(
    "/:ticketId",
    authorizePermission("ticket:read"),
    getSingleTicket
);

// =====================================================
// UPDATE TICKET
// PATCH /api/tickets/:ticketId
// Permission: ticket:update
// =====================================================

router.patch(
    "/:ticketId",
    authorizePermission("ticket:update"),
    updateTicket
);

// =====================================================
// ASSIGN / UNASSIGN TICKET
// PATCH /api/tickets/:ticketId/assign
// Permission: ticket:assign
// =====================================================

router.patch(
    "/:ticketId/assign",
    authorizePermission("ticket:assign"),
    assignTicket
);

// =====================================================
// UPDATE TICKET STATUS
// PATCH /api/tickets/:ticketId/status
// Permission: ticket:update
// =====================================================

router.patch(
    "/:ticketId/status",
    authorizePermission("ticket:update"),
    updateTicketStatus
);

// =====================================================
// DELETE TICKET
// DELETE /api/tickets/:ticketId?organizationId=...
// Permission: ticket:delete
// =====================================================

router.delete(
    "/:ticketId",
    authorizePermission("ticket:delete"),
    deleteTicket
);

export default router;
