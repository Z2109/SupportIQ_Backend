
import Joi from "joi";

// ============================================
// CREATE CUSTOMER VALIDATOR
// ============================================

export const createCustomerSchema = Joi.object({
  organizationId: Joi.string()
    .guid({ version: ["uuidv4"] })
    .required(),

  name: Joi.string()
    .trim()
    .min(2)
    .max(100)
    .required(),

  email: Joi.string()
    .trim()
    .email()
    .lowercase()
    .required(),

  phone: Joi.string()
    .trim()
    .max(20)
    .allow("", null)
    .optional(),

  company: Joi.string()
    .trim()
    .max(150)
    .allow("", null)
    .optional(),
}).required();

// ============================================
// UPDATE CUSTOMER VALIDATOR
// ============================================

export const updateCustomerSchema = Joi.object({
  organizationId: Joi.string()
    .guid({ version: ["uuidv4"] })
    .required(),

  name: Joi.string()
    .trim()
    .min(2)
    .max(100)
    .optional(),

  email: Joi.string()
    .trim()
    .email()
    .lowercase()
    .optional(),

  phone: Joi.string()
    .trim()
    .max(20)
    .allow("", null)
    .optional(),

  company: Joi.string()
    .trim()
    .max(150)
    .allow("", null)
    .optional(),
})
  .min(2)
  .required();
