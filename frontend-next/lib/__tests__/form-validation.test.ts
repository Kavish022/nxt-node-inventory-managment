import { describe, expect, it } from "vitest";
import {
  entityFieldRule,
  validPhone,
  validateField,
  FieldRule,
} from "../form-validation";
const rule = (resource: string, key: string): FieldRule => ({
  label: key,
  ...entityFieldRule(resource, key),
});
describe("Form input rules", () => {
  it.each([
    "+91 98765 43210",
    "(212) 555-0123",
    "+1 (212) 555-0123",
    "020 7946 0958",
    "9876543210",
  ])("accepts supported phone format %s", (value) =>
    expect(validPhone(value)).toBe(true),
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
  ])("rejects invalid phone %s", (value) =>
    expect(validPhone(value)).toBe(false),
  );
  it("validates required trimmed names, email syntax and identifier formats", () => {
    expect(validateField("   ", rule("suppliers", "name"))).toBeTruthy();
    expect(validateField(" X ", rule("suppliers", "name"))).toBeTruthy();
    expect(
      validateField(" Müller & Sons ", rule("suppliers", "name")),
    ).toBeUndefined();
    expect(
      validateField("not-an-email", rule("suppliers", "email")),
    ).toBeTruthy();
    expect(validateField("", rule("suppliers", "email"))).toBeUndefined();
    expect(validateField("SKU 001!", rule("products", "sku"))).toBeTruthy();
    expect(
      validateField("MOTOR-001/A", rule("products", "sku")),
    ).toBeUndefined();
  });
  it("rejects excessive precision, negative amounts and non-decimal inputs", () => {
    expect(
      validateField("0.29", rule("products", "costPrice")),
    ).toBeUndefined();
    for (const value of [
      "-1",
      "NaN",
      "Infinity",
      "1e3",
      "1.001",
      "10000000000",
    ])
      expect(validateField(value, rule("products", "costPrice"))).toBeTruthy();
    expect(
      validateField("1.2345", rule("products", "reorderQuantity")),
    ).toBeUndefined();
    expect(
      validateField("1.23456", rule("products", "reorderQuantity")),
    ).toBeTruthy();
  });
  it("requires a real lookup selection and enforces address limits", () => {
    expect(
      validateField("0", { label: "Category", type: "lookup", required: true }),
    ).toBeTruthy();
    expect(
      validateField("1", { label: "Category", type: "lookup", required: true }),
    ).toBeUndefined();
    expect(
      validateField("x".repeat(256), rule("customers", "billingAddress")),
    ).toBeTruthy();
  });
});
