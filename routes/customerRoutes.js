import express from "express";

import authMiddleware from "../middleware/authMiddleware.js";
import authorizePermission from "../middleware/authorizePermission.js";
import validateMiddleware from "../middleware/validateMiddleware.js";

import {
  createCustomerSchema,
  updateCustomerSchema,
} from "../validators/customerValidator.js";

import {
  createCustomer,
  getCustomers,
  getSingleCustomer,
  updateCustomer,
  deleteCustomer,
  getCustomerTicketHistory,
} from "../controllers/customerController.js";

const router = express.Router();

// All customer routes require authentication
router.use(authMiddleware);

// Create customer
router.post(
  "/",
  validateMiddleware(createCustomerSchema),
  authorizePermission("customer:create"),
  createCustomer
);

// Get all customers
router.get(
  "/",
  authorizePermission("customer:read"),
  getCustomers
);

// Get customer ticket history
router.get(
  "/:customerId/tickets",
  authorizePermission("customer:read"),
  getCustomerTicketHistory
);

// Get single customer
router.get(
  "/:customerId",
  authorizePermission("customer:read"),
  getSingleCustomer
);

// Update customer
router.patch(
  "/:customerId",
  validateMiddleware(updateCustomerSchema),
  authorizePermission("customer:update"),
  updateCustomer
);

// Deactivate customer
router.patch(
  "/:customerId/deactivate",
  authorizePermission("customer:delete"),
  deleteCustomer
);

export default router;