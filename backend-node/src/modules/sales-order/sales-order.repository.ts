import { Prisma, SalesOrderStatus } from "@prisma/client";
import { prisma } from "../../config/db";

type Tx = Prisma.TransactionClient;

export class SalesOrderRepository {
  static async findManyPaginated(
    where: Prisma.SalesOrderWhereInput,
    page: number,
    limit: number,
    tx: Tx | typeof prisma = prisma,
  ) {
    const [items, totalItems] = await Promise.all([
      tx.salesOrder.findMany({
        where,
        include: { customer: true, warehouse: true, items: true },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: "desc" },
      }),
      tx.salesOrder.count({ where }),
    ]);

    return { items, totalItems };
  }

  static async findById(id: number, tx: Tx | typeof prisma = prisma) {
    return tx.salesOrder.findUnique({
      where: { id },
      include: {
        customer: true,
        createdBy: { select: { name: true } },
        warehouse: true,
        items: { include: { product: true } },
        fulfillments: { include: { items: true } },
        returns: { include: { items: true } },
      },
    });
  }

  static async create(
    data: Prisma.SalesOrderCreateInput,
    tx: Tx | typeof prisma = prisma,
  ) {
    return tx.salesOrder.create({
      data,
      include: { items: true, customer: true, warehouse: true },
    });
  }

  static async updateStatus(
    id: number,
    status: SalesOrderStatus,
    tx: Tx | typeof prisma = prisma,
  ) {
    return tx.salesOrder.update({
      where: { id },
      data: { status },
    });
  }

  static async updateItemReservedQty(
    itemId: number,
    reservedQty: Prisma.Decimal,
    tx: Tx | typeof prisma = prisma,
  ) {
    return tx.salesOrderItem.update({
      where: { id: itemId },
      data: { reservedQty },
    });
  }

  static async updateItemFulfillment(
    itemId: number,
    fulfilledQty: Prisma.Decimal,
    reservedQty: Prisma.Decimal,
    tx: Tx | typeof prisma = prisma,
  ) {
    return tx.salesOrderItem.update({
      where: { id: itemId },
      data: { fulfilledQty, reservedQty },
    });
  }

  static async createFulfillment(
    data: Prisma.SalesFulfillmentCreateInput,
    tx: Tx | typeof prisma = prisma,
  ) {
    return tx.salesFulfillment.create({
      data,
      include: { items: true },
    });
  }

  static async createReturn(
    data: Prisma.SalesReturnCreateInput,
    tx: Tx | typeof prisma = prisma,
  ) {
    return tx.salesReturn.create({
      data,
      include: { items: true },
    });
  }

  static async findOrderItems(
    salesOrderId: number,
    tx: Tx | typeof prisma = prisma,
  ) {
    return tx.salesOrderItem.findMany({
      where: { salesOrderId },
    });
  }
}
