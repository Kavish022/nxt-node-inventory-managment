import { Prisma } from "@prisma/client";
import { prisma } from "../../config/db";

type Tx = Prisma.TransactionClient;

export class ReportsRepository {
  static async getValuationStocks(
    where: Prisma.WarehouseStockWhereInput,
    tx: Tx | typeof prisma = prisma,
  ) {
    return tx.warehouseStock.findMany({
      where,
      include: {
        warehouse: { select: { id: true, name: true, code: true } },
        product: {
          select: {
            id: true,
            sku: true,
            name: true,
            costPrice: true,
            sellingPrice: true,
            category: { select: { name: true } },
          },
        },
      },
      orderBy: { product: { name: "asc" } },
    });
  }

  static async getProductsForLowStock(
    warehouseId?: number,
    tx: Tx | typeof prisma = prisma,
  ) {
    return tx.product.findMany({
      where: { deletedAt: null },
      include: {
        category: { select: { name: true } },
        stocks: warehouseId
          ? { where: { warehouseId }, include: { warehouse: true } }
          : { include: { warehouse: true } },
      },
    });
  }

  static async getStockMovementsPaginated(
    where: Prisma.StockMovementWhereInput,
    page: number,
    limit: number,
    tx: Tx | typeof prisma = prisma,
    exportAll = false,
  ) {
    const [items, totalItems] = await Promise.all([
      tx.stockMovement.findMany({
        where,
        skip: exportAll ? undefined : (page - 1) * limit,
        take: exportAll ? undefined : limit,
        orderBy: { createdAt: "desc" },
        include: {
          product: { select: { id: true, sku: true, name: true } },
          warehouse: { select: { id: true, code: true, name: true } },
          createdBy: { select: { id: true, name: true, email: true } },
        },
      }),
      tx.stockMovement.count({ where }),
    ]);

    return { items, totalItems };
  }

  static async getPurchaseOrdersReport(
    where: Prisma.PurchaseOrderWhereInput,
    tx: Tx | typeof prisma = prisma,
  ) {
    return tx.purchaseOrder.findMany({
      where,
      include: {
        supplier: { select: { name: true } },
        warehouse: { select: { name: true } },
        items: true,
      },
      orderBy: { createdAt: "desc" },
    });
  }

  static async getSalesOrdersReport(
    where: Prisma.SalesOrderWhereInput,
    tx: Tx | typeof prisma = prisma,
  ) {
    return tx.salesOrder.findMany({
      where,
      include: {
        customer: { select: { name: true } },
        warehouse: { select: { name: true } },
        items: true,
      },
      orderBy: { createdAt: "desc" },
    });
  }
}
