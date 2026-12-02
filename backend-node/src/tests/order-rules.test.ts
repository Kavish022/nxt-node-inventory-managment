import { describe, expect, it } from "vitest";
import { Prisma } from "@prisma/client";
import {
  checkItems,
  orderLines,
  orderTotals,
  validateReturn,
} from "../modules/orders/order-rules";
import {
  adjustStockSchema,
  listStockQuerySchema,
} from "../modules/inventory/inventory.validation";
import { csv } from "../utils/csv";
const decimal = (value: number) => new Prisma.Decimal(value);
describe("Order and inventory invariants", () => {
  it("rejects overflowing order totals and discounts hidden by rounding", () => {
    expect(() =>
      orderTotals([{ productId: 1, quantity: 1000000, unitPrice: 1000000 }]),
    ).toThrow();
    expect(() =>
      orderLines([
        { productId: 1, quantity: 0.006, unitPrice: 1, discountAmount: 0.01 },
      ]),
    ).toThrow();
  });
  it("rejects duplicate products, empty lists and non-positive quantities", () => {
    expect(() => checkItems([])).toThrow();
    expect(() =>
      checkItems([
        { productId: 1, quantity: 2 },
        { productId: 1, quantity: 3 },
      ]),
    ).toThrow();
    expect(() => checkItems([{ productId: 1, quantity: 0 }])).toThrow();
  });
  it("rejects returns for unrelated products and cumulative over-returns", () => {
    const lines = [{ productId: 1, fulfilledQty: decimal(5) }];
    const previous = [{ items: [{ productId: 1, quantity: decimal(3) }] }];
    expect(() =>
      validateReturn([{ productId: 2, quantity: 1 }], lines, []),
    ).toThrow();
    expect(() =>
      validateReturn([{ productId: 1, quantity: 3 }], lines, previous),
    ).toThrow();
    expect(() =>
      validateReturn([{ productId: 1, quantity: 2 }], lines, previous),
    ).not.toThrow();
  });
  it("applies tax after discount using decimal arithmetic", () => {
    const items = [
      {
        productId: 1,
        quantity: 3,
        unitPrice: 0.1,
        discountAmount: 0.1,
        taxRate: 10,
      },
    ];
    expect(orderTotals(items).total.toString()).toBe("0.22");
    expect(() =>
      orderLines([
        { productId: 1, quantity: 1, unitPrice: 10, discountAmount: 11 },
      ]),
    ).toThrow();
  });
  it("allows a zero physical count but rejects a zero movement", () => {
    expect(
      adjustStockSchema.safeParse({
        productId: 1,
        warehouseId: 1,
        quantity: 0,
        type: "RECONCILIATION",
      }).success,
    ).toBe(true);
    expect(
      adjustStockSchema.safeParse({
        productId: 1,
        warehouseId: 1,
        quantity: 0,
        type: "STOCK_OUT",
      }).success,
    ).toBe(false);
    expect(listStockQuerySchema.parse({ lowStock: "false" }).lowStock).toBe(
      false,
    );
  });
  it("escapes CSV quotes, newlines and spreadsheet formulas", () => {
    expect(csv([["=SUM(A1)", 'a,"b"\nc', 12]])).toBe(
      '\uFEFF"\'=SUM(A1)","a,""b""\nc","12"',
    );
  });
});
