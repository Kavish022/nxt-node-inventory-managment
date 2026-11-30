import { Request, Response } from "express";
import { ApiResponse } from "../../utils/apiResponse";
import { ForbiddenError } from "../../utils/apiError";
import { Permissions } from "../../constants/permissions";
import { csv } from "../../utils/csv";
import { ReportsService } from "./reports.service";

function output(
  req: Request,
  res: Response,
  name: string,
  data: unknown,
  rows: unknown[][],
) {
  if (req.query.format === "csv") {
    if (!req.user?.permissions.includes(Permissions.REPORTS_EXPORT))
      throw new ForbiddenError("Export permission is required");
    res.type("text/csv").attachment(`${name}.csv`).send(csv(rows));
  } else ApiResponse.send(res, { data });
}
const number = (value: unknown) => (value ? Number(value) : undefined);
const filters = (req: Request) => ({
  warehouseId: number(req.query.warehouseId),
  startDate: req.query.startDate as string | undefined,
  endDate: req.query.endDate as string | undefined,
});
export class ReportsController {
  static async stockValuation(req: Request, res: Response) {
    const report = await ReportsService.getStockValuationReport(filters(req));
    output(req, res, "stock-valuation", report, [
      [
        "SKU",
        "Product",
        "Warehouse",
        "Quantity",
        "Reserved",
        "Available",
        "Cost value",
        "Retail value",
      ],
      ...report.items.map((row) => [
        row.sku,
        row.productName,
        row.warehouseName,
        row.quantity,
        row.reservedQuantity,
        row.availableQuantity,
        row.valuationAtCost,
        row.valuationAtRetail,
      ]),
    ]);
  }
  static async lowStock(req: Request, res: Response) {
    const report = await ReportsService.getLowStockReport({
      ...filters(req),
      page: Number(req.query.page || 1),
      limit: Number(req.query.limit || 20),
      exportAll: req.query.format === "csv",
    });
    output(req, res, "low-stock", report, [
      [
        "SKU",
        "Product",
        "Current stock",
        "Minimum",
        "Reorder quantity",
        "Deficit",
      ],
      ...report.items.map((row) => [
        row.sku,
        row.name,
        row.currentStock,
        row.minStockLevel,
        row.reorderQuantity,
        row.deficit,
      ]),
    ]);
  }
  static async stockMovements(req: Request, res: Response) {
    const report = await ReportsService.getStockMovementsReport({
      ...filters(req),
      page: Number(req.query.page || 1),
      limit: Number(req.query.limit || 20),
      productId: number(req.query.productId),
      exportAll: req.query.format === "csv",
    });
    output(req, res, "stock-movements", report, [
      [
        "Date",
        "SKU",
        "Product",
        "Warehouse",
        "Type",
        "Quantity",
        "Balance",
        "Actor",
        "Notes",
      ],
      ...report.items.map((row) => [
        row.createdAt.toISOString(),
        row.product.sku,
        row.product.name,
        row.warehouse.name,
        row.type,
        row.quantity.toString(),
        row.resultingQuantity.toString(),
        row.createdBy?.name,
        row.notes,
      ]),
    ]);
  }
  static async purchaseReport(req: Request, res: Response) {
    const report = await ReportsService.getPurchaseReport({
      ...filters(req),
      supplierId: number(req.query.supplierId),
    });
    output(req, res, "purchase-orders", report, [
      ["Order", "Date", "Supplier", "Warehouse", "Status", "Order value"],
      ...report.orders.map((row) => [
        row.orderNumber,
        row.createdAt.toISOString(),
        row.supplier.name,
        row.warehouse.name,
        row.status,
        row.total.toString(),
      ]),
    ]);
  }
  static async salesReport(req: Request, res: Response) {
    const report = await ReportsService.getSalesReport({
      ...filters(req),
      customerId: number(req.query.customerId),
    });
    output(req, res, "sales-orders", report, [
      ["Order", "Date", "Customer", "Warehouse", "Status", "Order value"],
      ...report.orders.map((row) => [
        row.orderNumber,
        row.createdAt.toISOString(),
        row.customer.name,
        row.warehouse.name,
        row.status,
        row.total.toString(),
      ]),
    ]);
  }
}
