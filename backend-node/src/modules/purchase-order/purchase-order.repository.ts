import { Prisma, PurchaseOrderStatus } from "@prisma/client";
import { prisma } from "../../config/db";

type Tx = Prisma.TransactionClient;

export class PurchaseOrderRepository {
  static async findManyPaginated(
    where: Prisma.PurchaseOrderWhereInput,
    page: number,
    limit: number,
    tx: Tx | typeof prisma = prisma,
  ) {
    const [items, totalItems] = await Promise.all([
      tx.purchaseOrder.findMany({
        where,
        include: { supplier: true, warehouse: true, items: true },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: "desc" },
      }),
      tx.purchaseOrder.count({ where }),
    ]);

    return { items, totalItems };
  }

  static async findById(id: number, tx: Tx | typeof prisma = prisma) {
    return tx.purchaseOrder.findUnique({
      where: { id },
      include: {
        supplier: true,
        createdBy: { select: { name: true } },
        warehouse: true,
        items: { include: { product: true } },
        receipts: { include: { items: true } },
      },
    });
  }

  static async create(
    data: Prisma.PurchaseOrderCreateInput,
    tx: Tx | typeof prisma = prisma,
  ) {
    return tx.purchaseOrder.create({
      data,
      include: { items: true, supplier: true, warehouse: true },
    });
  }

  static async updateStatus(
    id: number,
    status: PurchaseOrderStatus,
    extraData?: Partial<Prisma.PurchaseOrderUpdateInput>,
    tx: Tx | typeof prisma = prisma,
  ) {
    return tx.purchaseOrder.update({
      where: { id },
      data: { status, ...extraData },
    });
  }

  static async createGoodsReceipt(
    data: Prisma.GoodsReceiptCreateInput,
    tx: Tx | typeof prisma = prisma,
  ) {
    return tx.goodsReceipt.create({
      data,
      include: { items: true },
    });
  }

  static async updateOrderItemReceivedQty(
    itemId: number,
    receivedQty: Prisma.Decimal,
    tx: Tx | typeof prisma = prisma,
  ) {
    return tx.purchaseOrderItem.update({
      where: { id: itemId },
      data: { receivedQty },
    });
  }

  static async findOrderItems(
    purchaseOrderId: number,
    tx: Tx | typeof prisma = prisma,
  ) {
    return tx.purchaseOrderItem.findMany({
      where: { purchaseOrderId },
    });
  }
}
