import Joi from "joi";

export const createMessageSchema = Joi.object({
  organizationId: Joi.string()
    .guid({ version: ["uuidv4"] })
    .required(),

  content: Joi.string()
    .trim()
    .min(1)
    .max(10000)
    .required(),

  type: Joi.string()
    .valid("PUBLIC_REPLY", "INTERNAL_NOTE")
    .default("PUBLIC_REPLY"),
}).required();

export const updateMessageSchema = Joi.object({
  organizationId: Joi.string()
    .guid({ version: ["uuidv4"] })
    .required(),

  content: Joi.string()
    .trim()
    .min(1)
    .max(10000)
    .required(),
}).required();