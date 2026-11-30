import { z } from "zod";
import { quantitySchema, positiveQuantitySchema } from "./fields";

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  search: z.string().optional(),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

export const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const decimalSchema = z.coerce.number().finite();
export const positiveDecimalSchema = positiveQuantitySchema;
export const nonNegativeDecimalSchema = quantitySchema;

export const booleanQuerySchema = z
  .enum(["true", "false"])
  .transform((value) => value === "true");

export function uniqueProducts(items: Array<{ productId: number }>): boolean {
  return new Set(items.map((item) => item.productId)).size === items.length;
}
