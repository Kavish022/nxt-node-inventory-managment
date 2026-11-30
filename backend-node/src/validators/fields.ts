import { z } from "zod";
import { Prisma } from "@prisma/client";

export const nameSchema = (max: number) =>
  z
    .string()
    .trim()
    .min(2, "Use at least 2 characters")
    .max(max, `Use at most ${max} characters`);
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use at most ${max} characters`)
    .transform((value) => value || null)
    .nullable()
    .optional();
export const emailSchema = z
  .string()
  .trim()
  .max(255)
  .email("Enter an email such as name@example.com")
  .toLowerCase();
export const optionalEmail = z
  .string()
  .trim()
  .pipe(emailSchema.or(z.literal("")))
  .transform((value) => value || null)
  .nullable()
  .optional();
export function validPhone(value: string): boolean {
  const text = value.trim();
  const digits = text.replace(/\D/g, "");
  if (
    !/^\+?[0-9(][0-9 ()-]*[0-9)]$/.test(text) ||
    /\(\s*\)/.test(text) ||
    digits.length < 7 ||
    digits.length > 15
  )
    return false;
  let open = false;
  for (const character of text) {
    if (character === "(") {
      if (open) return false;
      open = true;
    }
    if (character === ")") {
      if (!open) return false;
      open = false;
    }
  }
  return !open;
}
export const phoneSchema = z
  .string()
  .trim()
  .max(40)
  .refine(
    (value) => value === "" || validPhone(value),
    "Use 7–15 digits with an optional leading +, spaces, hyphens or balanced parentheses",
  )
  .transform((value) => value || null)
  .nullable()
  .optional();
export const skuSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(
    /^[A-Za-z0-9][A-Za-z0-9._/-]*$/,
    "Use letters, digits, periods, hyphens, underscores or slashes",
  );
export const warehouseCodeSchema = z
  .string()
  .trim()
  .min(2)
  .max(32)
  .regex(
    /^[A-Za-z0-9][A-Za-z0-9_-]*$/,
    "Use letters, digits, hyphens or underscores",
  );

export function numberSchema(precision: number, max: number, min = 0) {
  return z
    .union([
      z.number(),
      z
        .string()
        .trim()
        .regex(
          /^(?:\d+(?:\.\d+)?|\.\d+)$/,
          "Enter a non-negative number using digits and a decimal point",
        ),
    ])
    .transform(Number)
    .pipe(
      z
        .number()
        .finite()
        .min(min)
        .max(max)
        .refine(
          (value) => new Prisma.Decimal(value).decimalPlaces() <= precision,
          `Use at most ${precision} decimal places`,
        ),
    );
}
export const amountSchema = numberSchema(2, 9999999999.99);
export const quantitySchema = numberSchema(4, 9999999999.9999);
export const positiveQuantitySchema = numberSchema(4, 9999999999.9999, 0.0001);
export const percentageSchema = numberSchema(2, 100);
