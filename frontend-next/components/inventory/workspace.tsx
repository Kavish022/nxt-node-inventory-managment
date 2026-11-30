"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/providers/auth-provider";
import { MAX_QUANTITY, validateField } from "@/lib/form-validation";
import { formatDate } from "@/lib/utils";
import { Product, WarehouseStock, StockMovement } from "@/types";
import { OrderEditor } from "@/components/orders/workspace";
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

export function InventoryWorkspace() {
  const { hasPermission } = useAuth();
  const [tab, setTab] = useState<"stock" | "movements">("stock");
  const [warehouseId, setWarehouseId] = useState(0);
  const [warehouseName, setWarehouseName] = useState("");
  const [search, setSearch] = useState("");
  const [lowStock, setLowStock] = useState(false);
  const [productId, setProductId] = useState(0);
  const [page, setPage] = useState(1);
  const [operation, setOperation] = useState<"adjust" | "transfer" | null>(
    null,
  );
  const [reorder, setReorder] = useState<{
    product: Product;
    quantity: number;
  } | null>(null);
  const query = useQuery({
    queryKey: [
      "inventory",
      tab,
      warehouseId,
      search,
      lowStock,
      productId,
      page,
    ],
    queryFn: async () =>
      (
        await apiClient.get(
          tab === "stock" ? "/inventory" : "/inventory/movements",
          {
            params: {
              page,
              limit: 15,
              warehouseId: warehouseId || undefined,
              ...(tab === "stock"
                ? { search, lowStock: lowStock || undefined }
                : { productId: productId || undefined }),
            },
          },
        )
      ).data.data as {
        items: (WarehouseStock & StockMovement)[];
        pagination: { totalPages: number; totalItems: number };
      },
  });
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-sky-600">
            Warehouse operations
          </p>
          <h1 className="mt-1 text-2xl font-bold">Stock & movements</h1>
          <p className="mt-1 text-sm text-slate-500">
            Track available stock, reservations and every movement.
          </p>
        </div>
        <div className="flex gap-2">
          {hasPermission("inventory:adjust") && (
            <button
              className={buttonClass}
              onClick={() => setOperation("adjust")}
            >
              Adjust stock
            </button>
          )}
          {hasPermission("inventory:transfer") && (
            <button
              className={secondaryClass}
              onClick={() => setOperation("transfer")}
            >
              Transfer stock
            </button>
          )}
        </div>
      </div>
      <div className="flex gap-2">
        {(["stock", "movements"] as const).map((value) => (
          <button
            key={value}
            aria-pressed={tab === value}
            className={tab === value ? buttonClass : secondaryClass}
            onClick={() => {
              setTab(value);
              setPage(1);
            }}
          >
            {value === "stock" ? "Stock balances" : "Movement ledger"}
          </button>
        ))}
      </div>
      <div className={panelClass}>
        <div className="mb-5 grid gap-4 sm:grid-cols-2">
          <div>
            <Field label="Warehouse">
              <Lookup
                path="/warehouses"
                label="Warehouse filter"
                value={warehouseId}
                initialLabel={warehouseName}
                onChange={(id, item) => {
                  setWarehouseId(id);
                  setWarehouseName(item.name);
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
          {tab === "stock" ? (
            <div className="grid content-start gap-3">
              <Field label="Search stock">
                <input
                  className={inputClass}
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setPage(1);
                  }}
                  placeholder="Product name, SKU or barcode"
                />
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={lowStock}
                  onChange={(event) => {
                    setLowStock(event.target.checked);
                    setPage(1);
                  }}
                />
                At or below minimum stock
              </label>
            </div>
          ) : (
            <div>
              <Field label="Product" required hint="Choose an active product.">
                <Lookup
                  path="/products"
                  label="Product filter"
                  value={productId}
                  activeOnly={false}
                  onChange={(id) => {
                    setProductId(id);
                    setPage(1);
                  }}
                />
              </Field>
              <button
                className="mt-2 text-xs text-sky-600"
                onClick={() => {
                  setProductId(0);
                  setPage(1);
                }}
              >
                All products
              </button>
            </div>
          )}
        </div>
        <ErrorMessage error={query.error} />
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-500">
              <tr>
                {(tab === "stock"
                  ? [
                      "Product",
                      "Warehouse",
                      "On hand",
                      "Reserved",
                      "Available",
                      "Actions",
                    ]
                  : [
                      "Date",
                      "Product",
                      "Warehouse",
                      "Type",
                      "Change",
                      "Balance",
                      "Actor / notes",
                    ]
                ).map((label) => (
                  <th className="p-3" key={label}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {query.data?.items.map((row) => (
                <tr
                  key={row.id}
                  className="border-t border-slate-100 dark:border-slate-800"
                >
                  {tab === "movements" && (
                    <td className="whitespace-nowrap p-3">
                      {formatDate(row.createdAt)}
                    </td>
                  )}
                  <td className="p-3">
                    <strong>{row.product?.name}</strong>
                    <span className="block text-xs text-slate-500">
                      {row.product?.sku}
                    </span>
                  </td>
                  <td className="p-3">{row.warehouse?.name}</td>
                  {tab === "stock" ? (
                    <>
                      <td className="p-3">{Number(row.quantity)}</td>
                      <td className="p-3">{Number(row.reservedQuantity)}</td>
                      <td className="p-3 font-semibold">
                        {Number(row.quantity) - Number(row.reservedQuantity)}
                      </td>
                      <td className="p-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <RowAction
                            action="history"
                            onClick={() => {
                              setProductId(row.productId);
                              setWarehouseId(row.warehouseId);
                              setTab("movements");
                              setPage(1);
                            }}
                          >
                            History
                          </RowAction>
                          {hasPermission("purchase-orders:write") &&
                            row.product && (
                              <RowAction
                                action="add"
                                onClick={() =>
                                  setReorder({
                                    product: row.product!,
                                    quantity: Math.max(
                                      Number(row.product!.reorderQuantity),
                                      Number(row.product!.minStockLevel) -
                                        Number(row.quantity),
                                      1,
                                    ),
                                  })
                                }
                              >
                                Replenish
                              </RowAction>
                            )}
                        </div>
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="p-3">
                        <Badge>{row.type}</Badge>
                      </td>
                      <td className="p-3 font-mono">
                        {Number(row.quantity) > 0 ? "+" : ""}
                        {Number(row.quantity)}
                      </td>
                      <td className="p-3">{Number(row.resultingQuantity)}</td>
                      <td className="max-w-xs p-3">
                        <span>{row.createdBy?.name || "System"}</span>
                        <span className="block text-xs text-slate-500">
                          {row.notes || "—"}
                        </span>
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {query.isLoading && (
          <p role="status" className="p-8 text-center text-slate-500">
            Loading inventory…
          </p>
        )}
        {!query.isLoading && !query.error && !query.data?.items.length && (
          <p className="p-8 text-center text-slate-500">
            No records match these filters.
          </p>
        )}
        {query.data && (
          <Pagination page={page} {...query.data.pagination} onPage={setPage} />
        )}
      </div>
      {operation && (
        <Modal
          title={operation === "transfer" ? "Transfer stock" : "Adjust stock"}
          onClose={() => setOperation(null)}
        >
          <StockOperation
            operation={operation}
            onClose={() => setOperation(null)}
          />
        </Modal>
      )}
      {reorder && (
        <Modal
          title="Create replenishment order"
          onClose={() => setReorder(null)}
        >
          <OrderEditor
            kind="purchase"
            onClose={() => setReorder(null)}
            initialLines={[
              {
                productId: reorder.product.id,
                product: {
                  name: reorder.product.name,
                  sku: reorder.product.sku,
                },
                quantity: reorder.quantity,
                unitPrice: reorder.product.costPrice,
              },
            ]}
          />
        </Modal>
      )}
    </div>
  );
}

function StockOperation({
  operation,
  onClose,
}: {
  operation: "adjust" | "transfer";
  onClose: () => void;
}) {
  const cache = useQueryClient();
  const [productId, setProductId] = useState(0);
  const [warehouseId, setWarehouseId] = useState(0);
  const [destinationId, setDestinationId] = useState(0);
  const [type, setType] = useState("STOCK_IN");
  const [quantity, setQuantity] = useState("");
  const [notes, setNotes] = useState("");
  const [validation, setValidation] = useState("");
  const save = useMutation({
    mutationFn: () =>
      apiClient.post(
        `/inventory/${operation}`,
        operation === "transfer"
          ? {
              productId,
              fromWarehouseId: warehouseId,
              toWarehouseId: destinationId,
              quantity: Number(quantity),
              notes,
            }
          : { productId, warehouseId, type, quantity: Number(quantity), notes },
      ),
    onSuccess: () => {
      cache.invalidateQueries();
      onClose();
    },
  });
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        const quantityError = validateField(quantity, {
          label: "Quantity",
          type: "number",
          required: true,
          min:
            operation === "adjust" &&
            ["ADJUSTMENT", "RECONCILIATION"].includes(type)
              ? 0
              : 0.0001,
          max: MAX_QUANTITY,
          precision: 4,
        });
        const reasonError = validateField(notes, {
          label: "Reason",
          required: true,
          maxLength: 500,
        });
        if (quantityError || reasonError) {
          setValidation(quantityError || reasonError || "");
          return;
        }
        if (operation === "transfer" && warehouseId === destinationId) {
          setValidation("Source and destination warehouses must be different.");
          return;
        }
        setValidation("");
        save.mutate();
      }}
    >
      <Field label="Product" required hint="Choose an active product.">
        <Lookup
          path="/products"
          label="Product"
          value={productId}
          onChange={setProductId}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={operation === "transfer" ? "Source warehouse" : "Warehouse"}
        >
          <Lookup
            path="/warehouses"
            label="Source warehouse"
            value={warehouseId}
            onChange={setWarehouseId}
          />
        </Field>
        {operation === "transfer" ? (
          <Field
            label="Destination warehouse"
            required
            hint="Choose a different warehouse from the source."
          >
            <Lookup
              path="/warehouses"
              label="Destination warehouse"
              value={destinationId}
              onChange={setDestinationId}
            />
          </Field>
        ) : (
          <Field label="Operation">
            <select
              className={inputClass}
              value={type}
              onChange={(event) => setType(event.target.value)}
            >
              {["STOCK_IN", "STOCK_OUT", "ADJUSTMENT", "RECONCILIATION"].map(
                (value) => (
                  <option key={value}>{value}</option>
                ),
              )}
            </select>
          </Field>
        )}
      </div>
      <Field
        required
        hint="Use up to 4 decimal places. Stock in/out must be positive; physical counts may be zero."
        label={
          ["ADJUSTMENT", "RECONCILIATION"].includes(type) &&
          operation === "adjust"
            ? "Counted physical balance (replaces on-hand quantity)"
            : "Quantity to move"
        }
      >
        <input
          className={inputClass}
          required
          type="number"
          min={
            operation === "adjust" &&
            ["ADJUSTMENT", "RECONCILIATION"].includes(type)
              ? 0
              : 0.0001
          }
          max={MAX_QUANTITY}
          step="0.0001"
          value={quantity}
          onChange={(event) => setQuantity(event.target.value)}
        />
      </Field>
      <Field
        label="Reason"
        required
        hint="Explain the stock change; up to 500 characters."
      >
        <textarea
          className={inputClass}
          required
          maxLength={500}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
        />
      </Field>
      <ErrorMessage error={validation || save.error} />
      <div className="flex justify-end">
        <button className={buttonClass} disabled={save.isPending}>
          {save.isPending ? "Posting…" : "Post stock operation"}
        </button>
      </div>
    </form>
  );
}
