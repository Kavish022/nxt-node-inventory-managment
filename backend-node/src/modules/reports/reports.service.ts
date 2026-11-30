import { Prisma } from "@prisma/client";
import { buildPagination } from "../../utils/pagination";
import { ReportsRepository } from "./reports.repository";

export class ReportsService {
  static async getStockValuationReport(query: { warehouseId?: number }) {
    const where: Prisma.WarehouseStockWhereInput = {
      product: { deletedAt: null },
      warehouse: { deletedAt: null },
      ...(query.warehouseId ? { warehouseId: query.warehouseId } : {}),
    };

    const stocks = await ReportsRepository.getValuationStocks(where);

    let totalValuationCost = new Prisma.Decimal(0);
    let totalValuationRetail = new Prisma.Decimal(0);
    let totalQuantity = new Prisma.Decimal(0);

    const rows = stocks.map((s) => {
      const lineCostVal = s.quantity.mul(s.product.costPrice);
      const lineRetailVal = s.quantity.mul(s.product.sellingPrice);
      totalQuantity = totalQuantity.plus(s.quantity);
      totalValuationCost = totalValuationCost.plus(lineCostVal);
      totalValuationRetail = totalValuationRetail.plus(lineRetailVal);

      return {
        stockId: s.id,
        warehouseCode: s.warehouse.code,
        warehouseName: s.warehouse.name,
        sku: s.product.sku,
        productName: s.product.name,
        category: s.product.category?.name ?? "Uncategorized",
        quantity: Number(s.quantity),
        reservedQuantity: Number(s.reservedQuantity),
        availableQuantity: Number(s.quantity.minus(s.reservedQuantity)),
        costPrice: Number(s.product.costPrice),
        sellingPrice: Number(s.product.sellingPrice),
        valuationAtCost: Number(lineCostVal.toFixed(2)),
        valuationAtRetail: Number(lineRetailVal.toFixed(2)),
      };
    });

    return {
      summary: {
        totalItems: rows.length,
        totalQuantity: Number(totalQuantity.toFixed(2)),
        totalValuationAtCost: Number(totalValuationCost.toFixed(2)),
        totalValuationAtRetail: Number(totalValuationRetail.toFixed(2)),
      },
      items: rows,
    };
  }

  static async getLowStockReport(query: {
    warehouseId?: number;
    page?: number;
    limit?: number;
    exportAll?: boolean;
  }) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 50;

    const products = await ReportsRepository.getProductsForLowStock(
      query.warehouseId,
    );

    const lowStockItems = products
      .map((p) => {
        const totalQty = p.stocks.reduce(
          (acc, s) => acc.plus(s.quantity),
          new Prisma.Decimal(0),
        );
        return {
          id: p.id,
          sku: p.sku,
          name: p.name,
          category: p.category.name,
          currentStock: Number(totalQty.toFixed(2)),
          minStockLevel: Number(p.minStockLevel),
          reorderQuantity: Number(p.reorderQuantity),
          costPrice: Number(p.costPrice),
          deficit: Number(p.minStockLevel.minus(totalQty).toFixed(2)),
        };
      })
      .filter((item) => item.currentStock <= item.minStockLevel);

    const totalItems = lowStockItems.length;
    const paginated = query.exportAll
      ? lowStockItems
      : lowStockItems.slice((page - 1) * limit, page * limit);

    return buildPagination(paginated, page, limit, totalItems);
  }

  static async getStockMovementsReport(query: {
    page?: number;
    limit?: number;
    exportAll?: boolean;
    productId?: number;
    warehouseId?: number;
    startDate?: string;
    endDate?: string;
  }) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 50;

    const where: Prisma.StockMovementWhereInput = {
      ...(query.productId ? { productId: query.productId } : {}),
      ...(query.warehouseId ? { warehouseId: query.warehouseId } : {}),
      ...(query.startDate || query.endDate
        ? {
            createdAt: {
              ...(query.startDate ? { gte: new Date(query.startDate) } : {}),
              ...(query.endDate
                ? { lt: new Date(new Date(query.endDate).getTime() + 86400000) }
                : {}),
            },
          }
        : {}),
    };

    const { items, totalItems } =
      await ReportsRepository.getStockMovementsPaginated(
        where,
        page,
        limit,
        undefined,
        query.exportAll,
      );
    return buildPagination(items, page, limit, totalItems);
  }

  static async getPurchaseReport(query: {
    startDate?: string;
    endDate?: string;
    supplierId?: number;
    warehouseId?: number;
  }) {
    const where: Prisma.PurchaseOrderWhereInput = {
      ...(query.warehouseId ? { warehouseId: query.warehouseId } : {}),
      ...(query.supplierId ? { supplierId: query.supplierId } : {}),
      ...(query.startDate || query.endDate
        ? {
            createdAt: {
              ...(query.startDate ? { gte: new Date(query.startDate) } : {}),
              ...(query.endDate
                ? { lt: new Date(new Date(query.endDate).getTime() + 86400000) }
                : {}),
            },
          }
        : {}),
    };

    const orders = await ReportsRepository.getPurchaseOrdersReport(where);

    let totalSpend = new Prisma.Decimal(0);
    orders.forEach((o) => {
      totalSpend = totalSpend.plus(o.total);
    });

    return {
      summary: {
        totalOrders: orders.length,
        totalSpend: Number(totalSpend.toFixed(2)),
      },
      orders,
    };
  }

  static async getSalesReport(query: {
    startDate?: string;
    endDate?: string;
    customerId?: number;
    warehouseId?: number;
  }) {
    const where: Prisma.SalesOrderWhereInput = {
      ...(query.warehouseId ? { warehouseId: query.warehouseId } : {}),
      ...(query.customerId ? { customerId: query.customerId } : {}),
      ...(query.startDate || query.endDate
        ? {
            createdAt: {
              ...(query.startDate ? { gte: new Date(query.startDate) } : {}),
              ...(query.endDate
                ? { lt: new Date(new Date(query.endDate).getTime() + 86400000) }
                : {}),
            },
          }
        : {}),
    };

    const orders = await ReportsRepository.getSalesOrdersReport(where);

    let totalRevenue = new Prisma.Decimal(0);
    orders.forEach((o) => {
      totalRevenue = totalRevenue.plus(o.total);
    });

    return {
      summary: {
        totalOrders: orders.length,
        totalRevenue: Number(totalRevenue.toFixed(2)),
      },
      orders,
    };
  }
}
