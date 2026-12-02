import { Prisma } from "@prisma/client";
import {
  BadRequestError,
  UnprocessableEntityError,
} from "../../utils/apiError";
import { lockRow } from "../../utils/inventoryTransaction";
import { uniqueProducts } from "../../validators/common";
import { moneyLineTotal, toDecimal } from "../../utils/stockMath";

export type OrderItemInput = {
  productId: number;
  quantity: number;
  unitPrice: number;
  taxRate?: number;
  discountAmount?: number;
};
export type QuantityInput = { productId: number; quantity: number };

export function checkItems(
  items: Array<{ productId: number; quantity: number }>,
) {
  if (!items.length || !uniqueProducts(items))
    throw new BadRequestError(
      "Select at least one item and use each product only once",
    );
  if (
    items.some((item) => !Number.isFinite(item.quantity) || item.quantity <= 0)
  )
    throw new BadRequestError("Quantities must be positive");
}

export function orderLines(items: OrderItemInput[]) {
  checkItems(items);
  return items.map((item) => {
    if (
      toDecimal(item.discountAmount ?? 0).greaterThan(
        toDecimal(item.quantity).times(item.unitPrice),
      )
    )
      throw new BadRequestError("A discount cannot exceed its line value");
    const line = moneyLineTotal(
      item.quantity,
      item.unitPrice,
      item.taxRate ?? 0,
      item.discountAmount ?? 0,
    );
    if (line.lineTotal.lessThan(0))
      throw new BadRequestError("A discount cannot exceed its line value");
    if (line.lineTotal.greaterThan("9999999999.99"))
      throw new BadRequestError("An item total cannot exceed 9,999,999,999.99");
    return {
      productId: item.productId,
      quantity: toDecimal(item.quantity),
      unitPrice: toDecimal(item.unitPrice),
      taxRate: toDecimal(item.taxRate ?? 0),
      discountAmount: toDecimal(item.discountAmount ?? 0),
      lineTotal: line.lineTotal,
    };
  });
}

export function orderTotals(items: OrderItemInput[]) {
  const totals = items.reduce(
    (sum, item) => {
      const line = moneyLineTotal(
        item.quantity,
        item.unitPrice,
        item.taxRate ?? 0,
        item.discountAmount ?? 0,
      );
      return {
        subtotal: sum.subtotal.plus(line.subtotal),
        taxAmount: sum.taxAmount.plus(line.taxAmount),
        discountAmount: sum.discountAmount.plus(item.discountAmount ?? 0),
        total: sum.total.plus(line.lineTotal),
      };
    },
    {
      subtotal: new Prisma.Decimal(0),
      taxAmount: new Prisma.Decimal(0),
      discountAmount: new Prisma.Decimal(0),
      total: new Prisma.Decimal(0),
    },
  );
  if (
    Object.values(totals).some(
      (value) => value.lessThan(0) || value.greaterThan("9999999999.99"),
    )
  )
    throw new BadRequestError(
      "Order totals must be between zero and 9,999,999,999.99",
    );
  return totals;
}

export async function checkOrderReferences(
  tx: Prisma.TransactionClient,
  input: { warehouseId: number; items: OrderItemInput[] },
  partner: { supplierId: number } | { customerId: number },
) {
  for (const id of input.items
    .map((item) => item.productId)
    .sort((a, b) => a - b))
    await lockRow(tx, "products", id);
  await lockRow(tx, "warehouses", input.warehouseId);
  if ("supplierId" in partner)
    await lockRow(tx, "suppliers", partner.supplierId);
  else await lockRow(tx, "customers", partner.customerId);
  const warehouse = await tx.warehouse.findFirst({
    where: { id: input.warehouseId, status: "ACTIVE", deletedAt: null },
  });
  const products = await tx.product.count({
    where: {
      id: { in: input.items.map((item) => item.productId) },
      status: "ACTIVE",
      deletedAt: null,
    },
  });
  const contact =
    "supplierId" in partner
      ? await tx.supplier.findFirst({
          where: { id: partner.supplierId, status: "ACTIVE", deletedAt: null },
        })
      : await tx.customer.findFirst({
          where: { id: partner.customerId, status: "ACTIVE", deletedAt: null },
        });
  if (!warehouse || !contact || products !== input.items.length)
    throw new UnprocessableEntityError(
      "Choose an active partner, warehouse and products",
    );
}

export function validateReturn(
  items: QuantityInput[],
  lines: Array<{ productId: number; fulfilledQty: Prisma.Decimal }>,
  previous: Array<{
    items: Array<{ productId: number; quantity: Prisma.Decimal }>;
  }>,
) {
  checkItems(items);
  for (const item of items) {
    const line = lines.find((value) => value.productId === item.productId);
    const returned = previous
      .flatMap((entry) => entry.items)
      .filter((entry) => entry.productId === item.productId)
      .reduce((sum, entry) => sum.plus(entry.quantity), new Prisma.Decimal(0));
    if (
      !line ||
      toDecimal(item.quantity).greaterThan(line.fulfilledQty.minus(returned))
    ) {
      throw new UnprocessableEntityError(
        "Return quantity exceeds the dispatched quantity still eligible for return",
      );
    }
  }
}
