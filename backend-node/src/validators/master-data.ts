import { z } from "zod";
import { PartnerStatus, ProductStatus, WarehouseStatus } from "@prisma/client";
import {
  amountSchema,
  emailSchema,
  nameSchema,
  optionalEmail,
  optionalText,
  phoneSchema,
  quantitySchema,
  skuSchema,
  warehouseCodeSchema,
} from "./fields";

const contact = {
  name: nameSchema(180),
  email: optionalEmail,
  phone: phoneSchema,
  city: optionalText(100),
  country: optionalText(100),
  status: z.nativeEnum(PartnerStatus).optional(),
};
export const supplierSchema = z.object({
  ...contact,
  address: optionalText(255),
  taxId: optionalText(64),
  productIds: z.array(z.number().int().positive()).max(100).optional(),
});
export const customerSchema = z.object({
  ...contact,
  billingAddress: optionalText(255),
  shippingAddress: optionalText(255),
});
export const warehouseSchema = z.object({
  code: warehouseCodeSchema,
  name: nameSchema(160),
  address: optionalText(255),
  city: optionalText(100),
  country: optionalText(100),
  managerId: z.number().int().positive().optional(),
  status: z.nativeEnum(WarehouseStatus).optional(),
});
export const categorySchema = z.object({
  name: nameSchema(120),
  description: optionalText(2000),
  parentId: z.number().int().positive().optional(),
});
export const productSchema = z.object({
  sku: skuSchema,
  barcode: z
    .string()
    .trim()
    .pipe(skuSchema.or(z.literal("")))
    .transform((value) => value || null)
    .nullable()
    .optional(),
  name: nameSchema(180),
  description: optionalText(2000),
  categoryId: z.number().int().positive(),
  brand: optionalText(120),
  unitOfMeasure: z.string().trim().min(1).max(32).optional(),
  costPrice: amountSchema,
  sellingPrice: amountSchema,
  minStockLevel: quantitySchema.optional(),
  maxStockLevel: quantitySchema.nullable().optional(),
  reorderQuantity: quantitySchema.optional(),
  status: z.nativeEnum(ProductStatus).optional(),
  images: z
    .array(
      z.object({
        url: z.string().url().max(500),
        altText: z.string().trim().max(160).optional(),
      }),
    )
    .max(20)
    .optional(),
});

const stockLimits = (value: {
  minStockLevel?: number;
  maxStockLevel?: number | null;
}) =>
  value.maxStockLevel == null ||
  value.minStockLevel === undefined ||
  value.maxStockLevel >= value.minStockLevel;
export const productCreateSchema = productSchema.refine(
  (value) => stockLimits({ ...value, minStockLevel: value.minStockLevel ?? 0 }),
  {
    path: ["maxStockLevel"],
    message: "Maximum stock must be at least the minimum stock",
  },
);
export const productUpdateSchema = productSchema
  .partial()
  .refine(stockLimits, {
    path: ["maxStockLevel"],
    message: "Maximum stock must be at least the minimum stock",
  });

// Exported for account validation without making contact fields mandatory there.
export { emailSchema };
