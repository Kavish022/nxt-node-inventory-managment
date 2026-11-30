"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/providers/auth-provider";
import {
  Badge,
  RowAction,
  ErrorMessage,
  Field,
  Lookup,
  Modal,
  Pagination,
  buttonClass,
  inputClass,
  panelClass,
  secondaryClass,
} from "@/components/workspace/ui";
import { OrderEditor } from "@/components/orders/workspace";
type Row = Record<string, unknown>;
const reports = {
  valuation: "Stock valuation",
  "low-stock": "Low stock",
  movements: "Movements",
  purchases: "Purchases",
  sales: "Sales",
};
type ReportName = keyof typeof reports;
const columns: Record<ReportName, Array<[string, string]>> = {
  valuation: [
    ["sku", "SKU"],
    ["productName", "Product"],
    ["warehouseName", "Warehouse"],
    ["quantity", "On hand"],
    ["reservedQuantity", "Reserved"],
    ["availableQuantity", "Available"],
    ["valuationAtCost", "Cost value"],
  ],
  "low-stock": [
    ["sku", "SKU"],
    ["name", "Product"],
    ["currentStock", "Stock"],
    ["minStockLevel", "Minimum"],
    ["deficit", "Deficit"],
    ["reorderQuantity", "Suggested reorder"],
  ],
  movements: [
    ["createdAt", "Date"],
    ["product.name", "Product"],
    ["warehouse.name", "Warehouse"],
    ["type", "Type"],
    ["quantity", "Change"],
    ["resultingQuantity", "Balance"],
  ],
  purchases: [
    ["orderNumber", "Order"],
    ["supplier.name", "Supplier"],
    ["warehouse.name", "Warehouse"],
    ["status", "Status"],
    ["total", "Order value"],
  ],
  sales: [
    ["orderNumber", "Order"],
    ["customer.name", "Customer"],
    ["warehouse.name", "Warehouse"],
    ["status", "Status"],
    ["total", "Order value"],
  ],
};
function cell(row: Row, key: string) {
  const parts = key.split(".");
  const value =
    parts.length === 2 ? (row[parts[0]] as Row)?.[parts[1]] : row[key];
  return String(value ?? "—");
}
export function ReportsWorkspace() {
  const { hasPermission } = useAuth();
  const [report, setReport] = useState<ReportName>("valuation");
  const [warehouseId, setWarehouseId] = useState(0);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<unknown>(null);
  const [reorder, setReorder] = useState<Row | null>(null);
  const historical = ["movements", "purchases", "sales"].includes(report);
  const params = {
    warehouseId: warehouseId || undefined,
    ...(historical
      ? { startDate: startDate || undefined, endDate: endDate || undefined }
      : {}),
    page,
    limit: 20,
  };
  const query = useQuery({
    queryKey: ["reports", report, params],
    queryFn: async () =>
      (await apiClient.get(`/reports/${report}`, { params })).data.data as {
        items?: Row[];
        orders?: Row[];
        summary?: Record<string, number>;
        pagination?: { totalPages: number; totalItems: number };
      },
  });
  const rows = query.data?.items || query.data?.orders || [];
  async function download() {
    setExporting(true);
    setExportError(null);
    try {
      const response = await apiClient.get(`/reports/${report}`, {
        params: { ...params, format: "csv" },
        responseType: "blob",
      });
      const url = URL.createObjectURL(response.data);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${report}.csv`;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setExportError(error);
    } finally {
      setExporting(false);
    }
  }
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Reports & exports</h1>
          <p className="mt-1 text-sm text-slate-500">
            Review warehouse positions and order activity. Order values do not
            represent collected payments.
          </p>
        </div>
        {hasPermission("reports:export") && (
          <button
            className={buttonClass}
            disabled={exporting || query.isLoading || !!query.error}
            onClick={download}
          >
            {exporting ? "Exporting…" : "Export all matching rows"}
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(reports) as ReportName[]).map((name) => (
          <button
            key={name}
            className={name === report ? buttonClass : secondaryClass}
            onClick={() => {
              setReport(name);
              setPage(1);
            }}
          >
            {reports[name]}
          </button>
        ))}
      </div>
      <div className={panelClass}>
        <div className="mb-5 grid items-start gap-4 sm:grid-cols-3">
          <div>
            <Field label="Warehouse">
              <Lookup
                path="/warehouses"
                label="Report warehouse"
                value={warehouseId}
                onChange={(id) => {
                  setWarehouseId(id);
                  setPage(1);
                }}
              />
            </Field>
            <button
              className="mt-2 text-xs text-sky-600"
              onClick={() => {
                setWarehouseId(0);
                setPage(1);
              }}
            >
              All warehouses
            </button>
          </div>
          {historical && (
            <>
              <Field label="Start date">
                <input
                  type="date"
                  className={inputClass}
                  value={startDate}
                  onChange={(event) => {
                    setStartDate(event.target.value);
                    setPage(1);
                  }}
                />
              </Field>
              <Field label="End date (inclusive)">
                <input
                  type="date"
                  className={inputClass}
                  min={startDate || undefined}
                  value={endDate}
                  onChange={(event) => {
                    setEndDate(event.target.value);
                    setPage(1);
                  }}
                />
              </Field>
            </>
          )}
        </div>
        <ErrorMessage error={query.error || exportError} />
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-500">
              <tr>
                {columns[report].map(([key, label]) => (
                  <th className="p-3" key={key}>
                    {label}
                  </th>
                ))}
                {report === "low-stock" &&
                  hasPermission("purchase-orders:write") && (
                    <th className="p-3">Action</th>
                  )}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr
                  key={String(row.id || row.stockId || index)}
                  className="border-t border-slate-100 dark:border-slate-800"
                >
                  {columns[report].map(([key]) => (
                    <td className="p-3" key={key}>
                      {key === "status" || key === "type" ? (
                        <Badge>{cell(row, key)}</Badge>
                      ) : key === "createdAt" ? (
                        new Date(cell(row, key)).toLocaleString()
                      ) : (
                        cell(row, key)
                      )}
                    </td>
                  ))}
                  {report === "low-stock" &&
                    hasPermission("purchase-orders:write") && (
                      <td className="p-3">
                        <RowAction action="add" onClick={() => setReorder(row)}>
                          Create purchase draft
                        </RowAction>
                      </td>
                    )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {query.isLoading && (
          <p role="status" className="p-8 text-center">
            Loading report…
          </p>
        )}
        {!query.isLoading && !query.error && !rows.length && (
          <p className="p-8 text-center text-slate-500">
            No records match these filters.
          </p>
        )}
        {query.data?.pagination && (
          <Pagination page={page} {...query.data.pagination} onPage={setPage} />
        )}
      </div>
      {reorder && (
        <Modal title="Replenish low stock" onClose={() => setReorder(null)}>
          <OrderEditor
            kind="purchase"
            onClose={() => setReorder(null)}
            initialLines={[
              {
                productId: Number(reorder.id),
                product: {
                  name: String(reorder.name),
                  sku: String(reorder.sku),
                },
                quantity: Math.max(
                  Number(reorder.reorderQuantity),
                  Number(reorder.deficit),
                  1,
                ),
                unitPrice: Number(reorder.costPrice || 0),
              },
            ]}
          />
        </Modal>
      )}
    </div>
  );
}
