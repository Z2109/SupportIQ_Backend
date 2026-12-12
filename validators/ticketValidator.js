
import Joi from "joi";

export const createTicketSchema = Joi.object({
  organizationId: Joi.string()
    .guid({ version: ["uuidv4"] })
    .required(),

  customer: Joi.object({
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
  }).required(),

  subject: Joi.string()
    .trim()
    .min(3)
    .max(200)
    .required(),

  description: Joi.string()
    .trim()
    .min(5)
    .max(10000)
    .required(),

  priority: Joi.string()
    .valid("LOW", "MEDIUM", "HIGH", "URGENT")
    .default("MEDIUM"),

  category: Joi.string()
    .trim()
    .max(100)
    .allow("", null)
    .optional(),

  assignedToId: Joi.string()
    .guid({ version: ["uuidv4"] })
    .allow(null)
    .optional(),

  tags: Joi.array()
    .items(
      Joi.string().trim().min(1).max(30)
    )
    .max(10)
    .unique()
    .default([]),
}).required();
