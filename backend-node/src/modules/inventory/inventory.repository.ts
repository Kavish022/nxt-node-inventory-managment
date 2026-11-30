import { Prisma } from "@prisma/client";
import { prisma } from "../../config/db";

type Tx = Prisma.TransactionClient;

export class InventoryRepository {
  static async lockStock(warehouseId: number, productId: number, tx: Tx) {
    await tx.warehouseStock.upsert({
      where: { uq_warehouse_product_stock: { warehouseId, productId } },
      create: { warehouseId, productId, quantity: 0, reservedQuantity: 0 },
      update: {},
    });
    await tx.$queryRaw`SELECT id FROM warehouse_stocks WHERE warehouseId = ${warehouseId} AND productId = ${productId} FOR UPDATE`;
  }
  static async getSettings(tx: Tx | typeof prisma = prisma) {
    return tx.inventorySetting.findFirst();
  }

  static async createDefaultSettings(tx: Tx | typeof prisma = prisma) {
    return tx.inventorySetting.create({
      data: { allowNegativeStock: false },
    });
  }

  static async updateSettings(
    id: number,
    allowNegativeStock: boolean,
    tx: Tx | typeof prisma = prisma,
  ) {
    return tx.inventorySetting.update({
      where: { id },
      data: { allowNegativeStock },
    });
  }

  static async getStock(
    warehouseId: number,
    productId: number,
    tx: Tx | typeof prisma = prisma,
  ) {
    return tx.warehouseStock.findUnique({
      where: {
        uq_warehouse_product_stock: {
          warehouseId,
          productId,
        },
      },
    });
  }

  static async upsertStock(
    warehouseId: number,
    productId: number,
    quantity: Prisma.Decimal,
    reservedQuantity: Prisma.Decimal,
    tx: Tx | typeof prisma = prisma,
  ) {
    return tx.warehouseStock.upsert({
      where: {
        uq_warehouse_product_stock: {
          warehouseId,
          productId,
        },
      },
      update: {
        quantity,
        reservedQuantity,
      },
      create: {
        warehouseId,
        productId,
        quantity,
        reservedQuantity,
      },
    });
  }

  static async createMovement(
    data: Prisma.StockMovementUncheckedCreateInput,
    tx: Tx | typeof prisma = prisma,
  ) {
    return tx.stockMovement.create({ data });
  }

  static async updateMovement(
    id: number,
    data: Prisma.StockMovementUpdateInput,
    tx: Tx | typeof prisma = prisma,
  ) {
    return tx.stockMovement.update({
      where: { id },
      data,
    });
  }

  static async findStocksPaginated(
    where: Prisma.WarehouseStockWhereInput,
    page: number,
    limit: number,
    tx: Tx | typeof prisma = prisma,
  ) {
    const [items, totalItems] = await Promise.all([
      tx.warehouseStock.findMany({
        where,
        include: {
          product: { include: { category: true } },
          warehouse: true,
        },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { updatedAt: "desc" },
      }),
      tx.warehouseStock.count({ where }),
    ]);

    return { items, totalItems };
  }

  static async findMovementsPaginated(
    where: Prisma.StockMovementWhereInput,
    page: number,
    limit: number,
    tx: Tx | typeof prisma = prisma,
  ) {
    const [items, totalItems] = await Promise.all([
      tx.stockMovement.findMany({
        where,
        include: {
          product: { select: { id: true, name: true, sku: true } },
          warehouse: { select: { id: true, name: true, code: true } },
          createdBy: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      tx.stockMovement.count({ where }),
    ]);

    return { items, totalItems };
  }

  static async findProductWithStocks(
    productId: number,
    tx: Tx | typeof prisma = prisma,
  ) {
    return tx.product.findUnique({
      where: { id: productId },
      include: { stocks: true },
    });
  }
}
