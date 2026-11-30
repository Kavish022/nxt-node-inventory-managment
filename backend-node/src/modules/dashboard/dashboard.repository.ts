import { Prisma } from '@prisma/client';
import { prisma } from '../../config/db';

type Tx = Prisma.TransactionClient;

export class DashboardRepository {
  static async getOverviewMetrics(stockWhere: Prisma.WarehouseStockWhereInput, tx: Tx | typeof prisma = prisma) {
    const [
      totalProducts,
      totalCategories,
      totalSuppliers,
      totalCustomers,
      totalPurchaseOrders,
      totalSalesOrders,
      stocks,
      productsWithStock,
    ] = await Promise.all([
      tx.product.count({ where: { deletedAt: null } }),
      tx.category.count({ where: { deletedAt: null } }),
      tx.supplier.count({ where: { deletedAt: null } }),
      tx.customer.count({ where: { deletedAt: null } }),
      tx.purchaseOrder.count(),
      tx.salesOrder.count(),
      tx.warehouseStock.findMany({
        where: stockWhere,
        include: {
          product: {
            select: {
              costPrice: true,
              sellingPrice: true,
            },
          },
        },
      }),
      tx.product.findMany({
        where: { deletedAt: null },
        select: {
          id: true,
          name: true,
          sku: true,
          minStockLevel: true,
          stocks: {
            where: stockWhere,
            select: { quantity: true },
          },
        },
      }),
    ]);

    return {
      totalProducts,
      totalCategories,
      totalSuppliers,
      totalCustomers,
      totalPurchaseOrders,
      totalSalesOrders,
      stocks,
      productsWithStock,
    };
  }

  static async getCategoriesWithStocks(warehouseId?: number, tx: Tx | typeof prisma = prisma) {
    return tx.category.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        name: true,
        products: {
          where: { deletedAt: null },
          select: {
            stocks: warehouseId
              ? { where: { warehouseId }, select: { quantity: true } }
              : { select: { quantity: true } },
          },
        },
      },
    });
  }

  static async getWarehousesWithStocks(tx: Tx | typeof prisma = prisma) {
    return tx.warehouse.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        code: true,
        name: true,
        stocks: {
          select: {
            quantity: true,
            product: { select: { costPrice: true } },
          },
        },
      },
    });
  }

  static async getLowStockProducts(tx: Tx | typeof prisma = prisma) {
    return tx.product.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        name: true,
        sku: true,
        minStockLevel: true,
        reorderQuantity: true,
        stocks: {
          select: {
            quantity: true,
            warehouse: { select: { name: true } },
          },
        },
      },
    });
  }

  static async getRecentOrdersForTrends(sixMonthsAgo: Date, tx: Tx | typeof prisma = prisma) {
    return Promise.all([
      tx.purchaseOrder.findMany({
        where: {
          createdAt: { gte: sixMonthsAgo },
          status: { in: ['APPROVED', 'PARTIALLY_RECEIVED', 'RECEIVED'] },
        },
        select: { createdAt: true, total: true },
      }),
      tx.salesOrder.findMany({
        where: {
          createdAt: { gte: sixMonthsAgo },
          status: { in: ['CONFIRMED', 'RESERVED', 'PARTIALLY_FULFILLED', 'FULFILLED'] },
        },
        select: { createdAt: true, total: true },
      }),
    ]);
  }

  static async getRecentActivities(tx: Tx | typeof prisma = prisma) {
    return Promise.all([
      tx.stockMovement.findMany({
        take: 10,
        orderBy: { createdAt: 'desc' },
        include: {
          product: { select: { name: true, sku: true } },
          warehouse: { select: { name: true, code: true } },
          createdBy: { select: { name: true } },
        },
      }),
      tx.purchaseOrder.findMany({
        take: 5,
        orderBy: { createdAt: 'desc' },
        include: {
          supplier: { select: { name: true } },
          warehouse: { select: { name: true } },
        },
      }),
      tx.salesOrder.findMany({
        take: 5,
        orderBy: { createdAt: 'desc' },
        include: {
          customer: { select: { name: true } },
          warehouse: { select: { name: true } },
        },
      }),
    ]);
  }
}
