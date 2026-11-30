import { Prisma } from '@prisma/client';
import { DashboardRepository } from './dashboard.repository';

export class DashboardService {
  static async getOverview(warehouseId?: number) {
    const stockWhere: Prisma.WarehouseStockWhereInput = warehouseId
      ? { warehouseId }
      : {};

    const metrics = await DashboardRepository.getOverviewMetrics(stockWhere);

    let totalStockQuantity = new Prisma.Decimal(0);
    let totalInventoryValue = new Prisma.Decimal(0);

    for (const s of metrics.stocks) {
      totalStockQuantity = totalStockQuantity.plus(s.quantity);
      totalInventoryValue = totalInventoryValue.plus(s.quantity.mul(s.product.costPrice));
    }

    let lowStockCount = 0;
    let outOfStockCount = 0;

    for (const p of metrics.productsWithStock) {
      const currentQty = p.stocks.reduce(
        (sum, item) => sum.plus(item.quantity),
        new Prisma.Decimal(0)
      );

      if (currentQty.lte(0)) {
        outOfStockCount++;
      } else if (currentQty.lte(p.minStockLevel)) {
        lowStockCount++;
      }
    }

    return {
      totalProducts: metrics.totalProducts,
      totalCategories: metrics.totalCategories,
      totalStockQuantity: Number(totalStockQuantity.toFixed(2)),
      totalInventoryValue: Number(totalInventoryValue.toFixed(2)),
      lowStockCount,
      outOfStockCount,
      totalSuppliers: metrics.totalSuppliers,
      totalCustomers: metrics.totalCustomers,
      totalPurchaseOrders: metrics.totalPurchaseOrders,
      totalSalesOrders: metrics.totalSalesOrders,
    };
  }

  static async getAnalytics(warehouseId?: number) {
    // 1. Category-wise inventory distribution
    const categories = await DashboardRepository.getCategoriesWithStocks(warehouseId);

    const categoryDistribution = categories.map((cat) => {
      let totalQty = new Prisma.Decimal(0);
      for (const prod of cat.products) {
        for (const st of prod.stocks) {
          totalQty = totalQty.plus(st.quantity);
        }
      }
      return {
        categoryId: cat.id,
        categoryName: cat.name,
        totalQuantity: Number(totalQty.toFixed(2)),
      };
    }).filter((c) => c.totalQuantity > 0);

    // 2. Warehouse-wise inventory distribution
    const warehouses = await DashboardRepository.getWarehousesWithStocks();

    const warehouseDistribution = warehouses.map((w) => {
      let totalQty = new Prisma.Decimal(0);
      let totalVal = new Prisma.Decimal(0);
      for (const st of w.stocks) {
        totalQty = totalQty.plus(st.quantity);
        totalVal = totalVal.plus(st.quantity.mul(st.product.costPrice));
      }
      return {
        warehouseId: w.id,
        code: w.code,
        name: w.name,
        totalQuantity: Number(totalQty.toFixed(2)),
        totalValue: Number(totalVal.toFixed(2)),
      };
    });

    // 3. Low stock alert items
    const lowStockProducts = await DashboardRepository.getLowStockProducts();

    const lowStockAlerts = lowStockProducts
      .map((p) => {
        const totalQty = p.stocks.reduce(
          (sum, s) => sum.plus(s.quantity),
          new Prisma.Decimal(0)
        );
        return {
          id: p.id,
          name: p.name,
          sku: p.sku,
          currentStock: Number(totalQty.toFixed(2)),
          minStockLevel: Number(p.minStockLevel),
          reorderQuantity: Number(p.reorderQuantity),
        };
      })
      .filter((p) => p.currentStock <= p.minStockLevel)
      .slice(0, 10);

    // 4. Monthly Purchases vs Sales (past 6 months)
    const now = new Date();
    const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);

    const [purchaseOrders, salesOrders] = await DashboardRepository.getRecentOrdersForTrends(sixMonthsAgo);

    const monthlyTrends: Record<string, { month: string; purchases: number; sales: number }> = {};
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const monthLabel = d.toLocaleString('default', { month: 'short' });
      monthlyTrends[key] = { month: monthLabel, purchases: 0, sales: 0 };
    }

    for (const po of purchaseOrders) {
      const key = `${po.createdAt.getFullYear()}-${String(po.createdAt.getMonth() + 1).padStart(2, '0')}`;
      if (monthlyTrends[key]) {
        monthlyTrends[key].purchases += Number(po.total);
      }
    }

    for (const so of salesOrders) {
      const key = `${so.createdAt.getFullYear()}-${String(so.createdAt.getMonth() + 1).padStart(2, '0')}`;
      if (monthlyTrends[key]) {
        monthlyTrends[key].sales += Number(so.total);
      }
    }

    return {
      categoryDistribution,
      warehouseDistribution,
      lowStockAlerts,
      monthlyTrends: Object.values(monthlyTrends),
    };
  }

  static async getRecentActivities() {
    const [movements, purchaseOrders, salesOrders] = await DashboardRepository.getRecentActivities();

    return {
      stockMovements: movements,
      purchaseOrders,
      salesOrders,
    };
  }
}
