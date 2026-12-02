import { z } from "zod";
import { paginationQuerySchema } from "../../validators/common";
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const parsed = new Date(value);
    return (
      !Number.isNaN(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === value
    );
  }, "Invalid date");
export const reportQuery = paginationQuerySchema
  .extend({
    warehouseId: z.coerce.number().int().positive().optional(),
    productId: z.coerce.number().int().positive().optional(),
    supplierId: z.coerce.number().int().positive().optional(),
    customerId: z.coerce.number().int().positive().optional(),
    startDate: date.optional(),
    endDate: date.optional(),
    format: z.enum(["csv", "json"]).optional(),
  })
  .refine(
    (query) =>
      !query.startDate || !query.endDate || query.startDate <= query.endDate,
    "Start date must precede end date",
  );
