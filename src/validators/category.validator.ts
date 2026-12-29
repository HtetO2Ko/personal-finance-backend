import { z } from "zod";
import { TRANSACTION_TYPES } from "../types/category.types.js";

const categoryFields = {
  name: z.string().trim().min(1).max(100),
  type: z.enum(TRANSACTION_TYPES),
  remark: z.string().optional(),
  isActive: z.boolean(),
};

export const createCategorySchema = z.object({
  name: categoryFields.name,
  type: categoryFields.type,
  remark: categoryFields.remark,
});

export const updateCategorySchema = z.object({
  name: categoryFields.name.optional(),
  type: categoryFields.type.optional(),
  remark: categoryFields.remark,
  isActive: categoryFields.isActive.optional(),
}).refine((input) => Object.keys(input).length > 0, {
  message: "At least one category field must be provided",
});
