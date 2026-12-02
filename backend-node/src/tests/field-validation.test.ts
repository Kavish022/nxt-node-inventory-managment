import { describe, expect, it } from "vitest";
import {
  amountSchema,
  phoneSchema,
  positiveQuantitySchema,
  quantitySchema,
} from "../validators/fields";
import {
  categorySchema,
  customerSchema,
  productCreateSchema,
  productUpdateSchema,
  supplierSchema,
  warehouseSchema,
} from "../validators/master-data";
import { registerSchema } from "../modules/auth/auth.validation";
describe("API field validation", () => {
  it.each([
    "+91 98765 43210",
    "(212) 555-0123",
    "+1 (212) 555-0123",
    "020 7946 0958",
    "9876543210",
  ])("accepts supported phone format %s", (value) =>
    expect(phoneSchema.safeParse(value).success).toBe(true),
  );
  it.each([
    "abc",
    "12345",
    "1234567890123456",
    "+91 98abc43210",
    "++1234567890",
    "(1234567890",
    "1234567890)",
    "()1234567890",
    1234567890,
  ])("rejects invalid phone %s", (value) =>
    expect(phoneSchema.safeParse(value).success).toBe(false),
  );
  it("normalizes contact data and supports clearing optional fields", () => {
    const result = supplierSchema.parse({
      name: "  Müller & Sons  ",
      email: " SALES@example.com ",
      phone: "+91 98765 43210",
      address: "  Street 1  ",
    });
    expect(result).toMatchObject({
      name: "Müller & Sons",
      email: "sales@example.com",
      address: "Street 1",
    });
    expect(
      customerSchema.partial().parse({ email: "   ", phone: "", city: null }),
    ).toEqual({ email: null, phone: null, city: null });
  });
  it("rejects malformed input types, blank names and database-overflow lengths", () => {
    expect(supplierSchema.safeParse({ name: "  " }).success).toBe(false);
    expect(customerSchema.safeParse({ name: 1234 }).success).toBe(false);
    expect(
      supplierSchema.safeParse({ name: "Valid name", address: "a".repeat(256) })
        .success,
    ).toBe(false);
    expect(categorySchema.safeParse({ name: "c".repeat(121) }).success).toBe(
      false,
    );
    expect(
      warehouseSchema.safeParse({ name: "West depot", code: "WH SPACE!" })
        .success,
    ).toBe(false);
    expect(
      registerSchema.safeParse({
        name: "  ",
        email: "a@example.com",
        password: "Example@123",
      }).success,
    ).toBe(false);
  });
  it("does not coerce blank values, null or booleans to zero", () => {
    for (const value of ["", " ", null, false, true, [], {}, "1e3"])
      expect(amountSchema.safeParse(value).success).toBe(false);
    expect(amountSchema.parse("0.29")).toBe(0.29);
    expect(amountSchema.safeParse(1.001).success).toBe(false);
    expect(amountSchema.safeParse(10000000000).success).toBe(false);
    expect(quantitySchema.parse("1.2345")).toBe(1.2345);
    expect(quantitySchema.safeParse("1.23456").success).toBe(false);
    expect(positiveQuantitySchema.safeParse(0).success).toBe(false);
  });
  it("validates product codes, stock thresholds and partial updates", () => {
    const product = {
      name: "Motor",
      sku: "MOTOR-001/A",
      categoryId: 1,
      costPrice: 10.99,
      sellingPrice: 20,
    };
    expect(productCreateSchema.safeParse(product).success).toBe(true);
    expect(
      productCreateSchema.safeParse({ ...product, sku: "INVALID SKU!" })
        .success,
    ).toBe(false);
    expect(
      productCreateSchema.safeParse({
        ...product,
        minStockLevel: 10,
        maxStockLevel: 5,
      }).success,
    ).toBe(false);
    expect(productUpdateSchema.parse({ maxStockLevel: null })).toEqual({
      maxStockLevel: null,
    });
    expect(productUpdateSchema.parse({ brand: "" })).toEqual({ brand: null });
  });
});
