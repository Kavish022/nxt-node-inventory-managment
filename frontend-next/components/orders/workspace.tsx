"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { MAX_AMOUNT, MAX_QUANTITY, validateField } from "@/lib/form-validation";
import { formatCurrency, formatDate } from "@/lib/utils";
import { useAuth } from "@/providers/auth-provider";
import {
  Badge,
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

type Kind = "purchase" | "sales";
type Line = {
  id?: number;
  productId: number;
  quantity: number | string;
  unitPrice: number | string;
  taxRate?: number | string;
  discountAmount?: number | string;
  receivedQty?: number | string;
  fulfilledQty?: number | string;
  reservedQty?: number | string;
  product?: { name: string; sku: string };
};
type Document = {
  id: number;
  receiptNumber?: string;
  fulfillmentNo?: string;
  returnNumber?: string;
  createdAt: string;
  createdById?: number;
  notes?: string;
  reason?: string;
  items: Array<{ productId: number; quantity: string | number }>;
};
type Order = {
  id: number;
  orderNumber: string;
  status: string;
  supplierId?: number;
  customerId?: number;
  warehouseId: number;
  notes?: string;
  total: number | string;
  createdAt: string;
  approvedAt?: string;
  cancelledAt?: string;
  supplier?: { name: string };
  customer?: { name: string };
  warehouse?: { name: string };
  createdBy?: { name: string };
  items: Line[];
  receipts?: Document[];
  fulfillments?: Document[];
  returns?: Document[];
  activity?: Array<{
    id: number;
    action: string;
    createdAt: string;
    user?: { name: string };
  }>;
};
const route = (kind: Kind) =>
  kind === "purchase" ? "/purchase-orders" : "/sales-orders";
const permission = (kind: Kind, action: string) =>
  `${kind === "purchase" ? "purchase" : "sales"}-orders:${action}`;
const statuses = (kind: Kind) =>
  kind === "purchase"
    ? [
        "DRAFT",
        "PENDING_APPROVAL",
        "APPROVED",
        "PARTIALLY_RECEIVED",
        "RECEIVED",
        "CANCELLED",
      ]
    : [
        "DRAFT",
        "CONFIRMED",
        "RESERVED",
        "PARTIALLY_FULFILLED",
        "FULFILLED",
        "RETURNED",
        "CANCELLED",
      ];

export function OrderList({ kind }: { kind: Kind }) {
  const { hasPermission } = useAuth();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [create, setCreate] = useState(false);
  const query = useQuery({
    queryKey: [`${kind}-orders`, page, search, status],
    queryFn: async () =>
      (
        await apiClient.get(route(kind), {
          params: { page, limit: 15, search, status: status || undefined },
        })
      ).data.data as {
        items: Order[];
        pagination: { totalPages: number; totalItems: number };
      },
  });
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-sky-600">
            Order operations
          </p>
          <h1 className="mt-1 text-2xl font-bold">
            {kind === "purchase" ? "Purchase orders" : "Sales orders"}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {kind === "purchase"
              ? "From supplier approval to warehouse receipt."
              : "From customer request to reservation, dispatch and return."}
          </p>
        </div>
        {hasPermission(permission(kind, "write")) && (
          <button className={buttonClass} onClick={() => setCreate(true)}>
            Create order
          </button>
        )}
      </div>
      <div className={panelClass}>
        <div className="mb-5 grid gap-3 sm:grid-cols-2">
          <input
            aria-label="Search orders"
            className={inputClass}
            value={search}
            placeholder="Search order number or partner…"
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
          <select
            aria-label="Order status"
            className={inputClass}
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            <option value="">All statuses</option>
            {statuses(kind).map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </div>
        <ErrorMessage error={query.error} />
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-500">
              <tr>
                {[
                  "Order",
                  "Partner",
                  "Warehouse",
                  "Date",
                  "Total",
                  "Status",
                ].map((heading) => (
                  <th className="px-3 py-3" key={heading}>
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {query.data?.items.map((order) => (
                <tr
                  className="border-t border-slate-100 dark:border-slate-800"
                  key={order.id}
                >
                  <td className="px-3 py-4">
                    <Link
                      className="font-semibold text-sky-600 hover:underline"
                      href={`${route(kind)}/${order.id}`}
                    >
                      {order.orderNumber}
                    </Link>
                  </td>
                  <td className="px-3 py-4">
                    {order.supplier?.name || order.customer?.name}
                  </td>
                  <td className="px-3 py-4">{order.warehouse?.name}</td>
                  <td className="whitespace-nowrap px-3 py-4">
                    {formatDate(order.createdAt)}
                  </td>
                  <td className="px-3 py-4">{formatCurrency(order.total)}</td>
                  <td className="px-3 py-4">
                    <Badge>{order.status}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {query.isLoading && (
          <p role="status" className="p-8 text-center text-slate-500">
            Loading orders…
          </p>
        )}
        {!query.isLoading && !query.error && !query.data?.items.length && (
          <p className="p-8 text-center text-slate-500">
            No orders match these filters.
          </p>
        )}
        {query.data && (
          <Pagination page={page} {...query.data.pagination} onPage={setPage} />
        )}
      </div>
      {create && (
        <Modal title="Create draft order" onClose={() => setCreate(false)}>
          <OrderEditor kind={kind} onClose={() => setCreate(false)} />
        </Modal>
      )}
    </div>
  );
}

export function OrderEditor({
  kind,
  order,
  onClose,
  initialLines = [],
}: {
  kind: Kind;
  order?: Order;
  onClose: () => void;
  initialLines?: Line[];
}) {
  const router = useRouter();
  const cache = useQueryClient();
  const [partnerId, setPartnerId] = useState(
    order?.supplierId || order?.customerId || 0,
  );
  const [warehouseId, setWarehouseId] = useState(order?.warehouseId || 0);
  const [notes, setNotes] = useState(order?.notes || "");
  const [lines, setLines] = useState<Line[]>(
    order?.items ||
      (initialLines.length
        ? initialLines
        : [{ productId: 0, quantity: 1, unitPrice: 0 }]),
  );
  const [validation, setValidation] = useState("");
  const save = useMutation({
    mutationFn: async () => {
      if (!partnerId || !warehouseId || lines.some((line) => !line.productId))
        throw new Error("Choose a partner, warehouse and every product.");
      if (new Set(lines.map((line) => line.productId)).size !== lines.length)
        throw new Error("Each product can appear only once.");
      const body = {
        [kind === "purchase" ? "supplierId" : "customerId"]: partnerId,
        warehouseId,
        notes,
        items: lines.map((line) => ({
          productId: line.productId,
          quantity: Number(line.quantity),
          unitPrice: Number(line.unitPrice),
          taxRate: Number(line.taxRate || 0),
          discountAmount: Number(line.discountAmount || 0),
        })),
      };
      return (
        await (order
          ? apiClient.patch(`${route(kind)}/${order.id}`, body)
          : apiClient.post(route(kind), body))
      ).data.data as Order;
    },
    onSuccess: (saved) => {
      cache.invalidateQueries();
      onClose();
      router.push(`${route(kind)}/${saved.id}`);
    },
  });
  function update(index: number, patch: Partial<Line>) {
    setLines((current) =>
      current.map((line, position) =>
        position === index ? { ...line, ...patch } : line,
      ),
    );
  }
  const total = lines.reduce(
    (sum, line) =>
      sum +
      (Number(line.quantity) * Number(line.unitPrice) -
        Number(line.discountAmount || 0)) *
        (1 + Number(line.taxRate || 0) / 100),
    0,
  );
  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        setValidation("");
        for (const [index, line] of lines.entries()) {
          for (const key of [
            "quantity",
            "unitPrice",
            "taxRate",
            "discountAmount",
          ] as const) {
            const message = validateField(String(line[key] ?? 0), {
              label: key,
              type: "number",
              required: true,
              min: key === "quantity" ? 0.0001 : 0,
              max:
                key === "quantity"
                  ? MAX_QUANTITY
                  : key === "taxRate"
                    ? 100
                    : MAX_AMOUNT,
              precision: key === "quantity" ? 4 : 2,
            });
            if (message) {
              setValidation(`Item ${index + 1}: ${message}`);
              return;
            }
          }
          if (
            Number(line.discountAmount || 0) >
            Number(line.quantity) * Number(line.unitPrice)
          ) {
            setValidation(
              `Item ${index + 1}: discount cannot exceed the item subtotal.`,
            );
            return;
          }
        }
        if (!Number.isFinite(total) || total > MAX_AMOUNT) {
          setValidation("Order total must not exceed 9,999,999,999.99.");
          return;
        }
        save.mutate();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={kind === "purchase" ? "Supplier" : "Customer"}
          required
          hint="Search and choose an active partner."
        >
          <Lookup
            path={kind === "purchase" ? "/suppliers" : "/customers"}
            label={kind === "purchase" ? "Supplier" : "Customer"}
            value={partnerId}
            initialLabel={order?.supplier?.name || order?.customer?.name}
            onChange={setPartnerId}
          />
        </Field>
        <Field
          label="Warehouse"
          required
          hint="Choose the warehouse that will receive or dispatch goods."
        >
          <Lookup
            path="/warehouses"
            label="Warehouse"
            value={warehouseId}
            initialLabel={order?.warehouse?.name}
            onChange={setWarehouseId}
          />
        </Field>
      </div>
      <div className="space-y-3">
        {lines.map((line, index) => (
          <div
            key={index}
            className="rounded-xl border border-slate-200 p-4 dark:border-slate-700"
          >
            <div className="mb-3 flex justify-between">
              <h3 className="text-sm font-semibold">Item {index + 1}</h3>
              <button
                type="button"
                className="text-sm text-rose-600 disabled:opacity-40"
                disabled={lines.length === 1}
                onClick={() =>
                  setLines(lines.filter((_, position) => position !== index))
                }
              >
                Remove
              </button>
            </div>
            <Lookup
              path="/products"
              label={`Product ${index + 1}`}
              value={line.productId}
              initialLabel={line.product?.name}
              onChange={(id, option) =>
                update(index, {
                  productId: id,
                  product: { name: option.name, sku: option.sku || "" },
                  unitPrice:
                    kind === "purchase"
                      ? option.costPrice || 0
                      : option.sellingPrice || 0,
                })
              }
            />
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(
                [
                  {
                    name: "quantity",
                    label: "Quantity",
                    step: "0.0001",
                    min: "0.0001",
                  },
                  {
                    name: "unitPrice",
                    label: "Unit price",
                    step: "0.01",
                    min: "0",
                  },
                  { name: "taxRate", label: "Tax %", step: "0.01", min: "0" },
                  {
                    name: "discountAmount",
                    label: "Discount",
                    step: "0.01",
                    min: "0",
                  },
                ] as const
              ).map((field) => (
                <Field
                  label={`${field.label} · item ${index + 1}`}
                  key={field.name}
                  required
                  hint={
                    field.name === "quantity"
                      ? "Greater than zero; up to 4 decimal places."
                      : field.name === "taxRate"
                        ? "0?100%; up to 2 decimal places."
                        : field.name === "discountAmount"
                          ? "Up to the item subtotal; 2 decimal places."
                          : "Zero or greater; up to 2 decimal places."
                  }
                >
                  <input
                    className={inputClass}
                    type="number"
                    min={field.min}
                    step={field.step}
                    max={
                      field.name === "taxRate"
                        ? 100
                        : field.name === "quantity"
                          ? MAX_QUANTITY
                          : field.name === "discountAmount"
                            ? Math.min(
                                MAX_AMOUNT,
                                Math.max(
                                  0,
                                  Number(line.quantity) *
                                    Number(line.unitPrice),
                                ),
                              )
                            : MAX_AMOUNT
                    }
                    required
                    value={line[field.name] ?? 0}
                    onChange={(event) =>
                      update(index, { [field.name]: event.target.value })
                    }
                  />
                </Field>
              ))}
            </div>
          </div>
        ))}
      </div>
      <button
        type="button"
        className={secondaryClass}
        onClick={() =>
          setLines([...lines, { productId: 0, quantity: 1, unitPrice: 0 }])
        }
      >
        Add another item
      </button>
      <Field label="Notes" required={false} hint="Up to 500 characters.">
        <textarea
          className={inputClass}
          value={notes}
          maxLength={500}
          onChange={(event) => setNotes(event.target.value)}
        />
      </Field>
      <p className="text-right text-lg font-bold">
        Estimated total: {formatCurrency(total)}
      </p>
      <ErrorMessage
        error={
          validation ||
          (save.error instanceof Error && !("response" in save.error)
            ? save.error.message
            : save.error)
        }
      />
      <div className="flex justify-end gap-2">
        <button type="button" className={secondaryClass} onClick={onClose}>
          Cancel
        </button>
        <button className={buttonClass} disabled={save.isPending}>
          {save.isPending ? "Saving…" : "Save draft"}
        </button>
      </div>
    </form>
  );
}

export function OrderDetail({ kind, id }: { kind: Kind; id: string }) {
  const cache = useQueryClient();
  const { hasPermission } = useAuth();
  const [edit, setEdit] = useState(false);
  const [operation, setOperation] = useState<
    "receive" | "fulfill" | "return" | null
  >(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const query = useQuery({
    queryKey: [`${kind}-order`, id],
    queryFn: async () =>
      (await apiClient.get(`${route(kind)}/${id}`)).data.data as Order,
  });
  const action = useMutation({
    mutationFn: (name: string) =>
      apiClient.post(`${route(kind)}/${id}/${name}`),
    onSuccess: () => {
      cache.invalidateQueries();
      setConfirm(null);
    },
  });
  if (query.isLoading) return <p role="status">Loading order…</p>;
  if (!query.data)
    return <ErrorMessage error={query.error || "Order not found"} />;
  const order = query.data;
  const writable = hasPermission(permission(kind, "write"));
  const canOperate = hasPermission(
    permission(kind, kind === "purchase" ? "receive" : "fulfill"),
  );
  const returned = (productId: number) =>
    (order.returns ?? [])
      .flatMap((entry) => entry.items)
      .filter((item) => item.productId === productId)
      .reduce((sum, item) => sum + Number(item.quantity), 0);
  const docs = [
    ...(order.receipts ?? []),
    ...(order.fulfillments ?? []),
    ...(order.returns ?? []),
  ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <div className="space-y-6">
      <Link
        className="text-sm font-medium text-sky-600 print:hidden"
        href={route(kind)}
      >
        ← All {kind} orders
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{order.orderNumber}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {order.supplier?.name || order.customer?.name} ·{" "}
            {order.warehouse?.name}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Badge>{order.status}</Badge>
          <button
            className={`${secondaryClass} print:hidden`}
            onClick={() => window.print()}
          >
            Print order
          </button>
        </div>
      </div>
      <ErrorMessage error={query.error || action.error} />
      <div className="flex flex-wrap gap-2 print:hidden">
        {writable && order.status === "DRAFT" && (
          <>
            <button className={secondaryClass} onClick={() => setEdit(true)}>
              Edit draft
            </button>
            <button
              className={buttonClass}
              disabled={action.isPending}
              onClick={() =>
                setConfirm(kind === "purchase" ? "submit" : "confirm")
              }
            >
              {kind === "purchase" ? "Submit for approval" : "Confirm order"}
            </button>
          </>
        )}
        {kind === "purchase" &&
          order.status === "PENDING_APPROVAL" &&
          hasPermission(permission(kind, "approve")) && (
            <button
              className={buttonClass}
              onClick={() => setConfirm("approve")}
            >
              Approve order
            </button>
          )}
        {kind === "purchase" &&
          ["APPROVED", "PARTIALLY_RECEIVED"].includes(order.status) &&
          canOperate && (
            <button
              className={buttonClass}
              onClick={() => setOperation("receive")}
            >
              Receive goods
            </button>
          )}
        {kind === "sales" &&
          ["CONFIRMED", "PARTIALLY_FULFILLED"].includes(order.status) &&
          writable && (
            <button
              className={secondaryClass}
              onClick={() => setConfirm("reserve")}
            >
              Reserve remaining stock
            </button>
          )}
        {kind === "sales" &&
          ["CONFIRMED", "RESERVED", "PARTIALLY_FULFILLED"].includes(
            order.status,
          ) &&
          canOperate && (
            <button
              className={buttonClass}
              onClick={() => setOperation("fulfill")}
            >
              Dispatch goods
            </button>
          )}
        {kind === "sales" &&
          canOperate &&
          order.items.some(
            (line) => Number(line.fulfilledQty || 0) > returned(line.productId),
          ) && (
            <button
              className={secondaryClass}
              onClick={() => setOperation("return")}
            >
              Return goods
            </button>
          )}
        {writable &&
          (kind === "purchase"
            ? ["DRAFT", "PENDING_APPROVAL", "APPROVED", "PARTIALLY_RECEIVED"]
            : ["DRAFT", "CONFIRMED", "RESERVED"]
          ).includes(order.status) && (
            <button
              className={`${secondaryClass} text-rose-600`}
              onClick={() => setConfirm("cancel")}
            >
              Cancel order
            </button>
          )}
      </div>
      <div className={panelClass}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-500">
              <tr>
                {[
                  "Product",
                  "Ordered",
                  kind === "purchase" ? "Received" : "Dispatched",
                  ...(kind === "sales" ? ["Reserved", "Returned"] : []),
                  "Unit price",
                ].map((label) => (
                  <th className="p-3" key={label}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {order.items.map((line) => (
                <tr
                  key={line.id}
                  className="border-t border-slate-100 dark:border-slate-800"
                >
                  <td className="p-3">
                    <span className="font-semibold">
                      {line.product?.name || `Product #${line.productId}`}
                    </span>
                    <span className="block text-xs text-slate-500">
                      {line.product?.sku}
                    </span>
                  </td>
                  <td className="p-3">{Number(line.quantity)}</td>
                  <td className="p-3">
                    {Number(line.receivedQty || line.fulfilledQty || 0)}
                  </td>
                  {kind === "sales" && (
                    <>
                      <td className="p-3">{Number(line.reservedQty || 0)}</td>
                      <td className="p-3">{returned(line.productId)}</td>
                    </>
                  )}
                  <td className="p-3">{formatCurrency(line.unitPrice)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-right text-xl font-bold">
          Total {formatCurrency(order.total)}
        </p>
        {order.notes && (
          <p className="mt-4 whitespace-pre-wrap text-sm text-slate-500">
            {order.notes}
          </p>
        )}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className={panelClass}>
          <h2 className="mb-4 font-bold">Goods history</h2>
          {!docs.length && (
            <p className="text-sm text-slate-500">
              Receipts, dispatches and returns will appear here.
            </p>
          )}
          {docs.map((document) => (
            <div
              key={
                document.receiptNumber ||
                document.fulfillmentNo ||
                document.returnNumber
              }
              className="border-t border-slate-100 py-3 dark:border-slate-800"
            >
              <div className="flex justify-between gap-2 text-sm">
                <Link
                  className="font-semibold text-sky-600 hover:underline"
                  href={`${route(kind)}/${id}/documents/${document.receiptNumber ? "receipt" : document.fulfillmentNo ? "dispatch" : "return"}-${document.id}`}
                >
                  {document.receiptNumber ||
                    document.fulfillmentNo ||
                    document.returnNumber}
                </Link>
                <span className="text-slate-500">
                  {formatDate(document.createdAt)}
                </span>
              </div>
              <p className="mt-1 text-sm">
                {document.items
                  .map(
                    (item) =>
                      `${order.items.find((line) => line.productId === item.productId)?.product?.name || item.productId}: ${Number(item.quantity)}`,
                  )
                  .join(", ")}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {document.notes || document.reason}
              </p>
            </div>
          ))}
        </section>
        <section className={panelClass}>
          <h2 className="mb-4 font-bold">Activity</h2>
          <p className="text-sm">
            Created {formatDate(order.createdAt)}
            {order.createdBy ? ` by ${order.createdBy.name}` : ""}
          </p>
          {order.activity?.map((entry) => (
            <p
              key={entry.id}
              className="mt-3 border-t border-slate-100 pt-3 text-sm dark:border-slate-800"
            >
              <span className="font-semibold">
                {entry.action.replaceAll("_", " ")}
              </span>{" "}
              · {entry.user?.name || "User"}
              <span className="block text-xs text-slate-500">
                {new Date(entry.createdAt).toLocaleString()}
              </span>
            </p>
          ))}
        </section>
      </div>
      {edit && (
        <Modal title="Edit draft order" onClose={() => setEdit(false)}>
          <OrderEditor
            kind={kind}
            order={order}
            onClose={() => setEdit(false)}
          />
        </Modal>
      )}
      {operation && (
        <Modal
          title={
            operation === "receive"
              ? "Receive goods"
              : operation === "return"
                ? "Return goods"
                : "Dispatch goods"
          }
          onClose={() => setOperation(null)}
        >
          <QuantityOperation
            kind={kind}
            order={order}
            operation={operation}
            onClose={() => setOperation(null)}
          />
        </Modal>
      )}
      {confirm && (
        <Modal
          title={`${confirm[0].toUpperCase()}${confirm.slice(1)} order`}
          onClose={() => setConfirm(null)}
        >
          <p className="mb-5 text-sm">
            {confirm === "cancel"
              ? "Cancel the remaining order? Received goods remain in inventory. Any sales reservations will be released."
              : `Apply this action to ${order.orderNumber}?`}
          </p>
          <ErrorMessage error={action.error} />
          <div className="mt-4 flex justify-end gap-2">
            <button className={secondaryClass} onClick={() => setConfirm(null)}>
              Back
            </button>
            <button
              className={buttonClass}
              disabled={action.isPending}
              onClick={() => action.mutate(confirm)}
            >
              {action.isPending ? "Processing…" : "Confirm action"}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function QuantityOperation({
  kind,
  order,
  operation,
  onClose,
}: {
  kind: Kind;
  order: Order;
  operation: "receive" | "fulfill" | "return";
  onClose: () => void;
}) {
  const cache = useQueryClient();
  const [quantities, setQuantities] = useState<Record<number, string>>({});
  const [notes, setNotes] = useState("");
  const [invalid, setInvalid] = useState("");
  const lines = order.items
    .map((line) => ({
      ...line,
      remaining:
        operation === "return"
          ? Number(line.fulfilledQty || 0) -
            (order.returns ?? [])
              .flatMap((entry) => entry.items)
              .filter((item) => item.productId === line.productId)
              .reduce((sum, item) => sum + Number(item.quantity), 0)
          : Number(line.quantity) -
            Number(
              operation === "receive"
                ? line.receivedQty || 0
                : line.fulfilledQty || 0,
            ),
    }))
    .filter((line) => line.remaining > 0);
  const mutation = useMutation({
    mutationFn: async () => {
      const items = lines
        .map((line) => ({
          productId: line.productId,
          quantity: Number(quantities[line.productId] || 0),
        }))
        .filter((item) => item.quantity > 0);
      if (!items.length) {
        setInvalid("Enter a positive quantity for at least one item.");
        throw new Error("Choose an item");
      }
      return apiClient.post(`${route(kind)}/${order.id}/${operation}`, {
        items,
        notes,
        reason: notes,
      });
    },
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
        setInvalid("");
        for (const line of lines) {
          const invalid = validateField(quantities[line.productId] || "", {
            label: "Quantity",
            type: "number",
            min: 0,
            max: line.remaining,
            precision: 4,
          });
          if (invalid) {
            setInvalid(invalid);
            return;
          }
        }
        if (operation === "return" && !notes.trim()) {
          setInvalid("Enter a return reason.");
          return;
        }
        mutation.mutate();
      }}
    >
      <p className="text-sm text-slate-500">
        Enter only the quantities processed now. Remaining quantities stay on
        the order.
      </p>
      {lines.map((line) => (
        <Field
          key={line.productId}
          label={`${line.product?.name || line.productId} · eligible: ${line.remaining}`}
        >
          <input
            className={inputClass}
            type="number"
            min="0"
            max={line.remaining}
            step="0.0001"
            value={quantities[line.productId] || ""}
            placeholder="0"
            onChange={(event) =>
              setQuantities({
                ...quantities,
                [line.productId]: event.target.value,
              })
            }
          />
        </Field>
      ))}
      <Field
        label={operation === "return" ? "Return reason" : "Notes"}
        required={operation === "return"}
        hint="Up to 500 characters. Explain why goods are being returned."
      >
        <textarea
          className={inputClass}
          value={notes}
          maxLength={500}
          required={operation === "return"}
          onChange={(event) => setNotes(event.target.value)}
        />
      </Field>
      <ErrorMessage error={invalid || mutation.error} />
      <div className="flex justify-end">
        <button className={buttonClass} disabled={mutation.isPending}>
          {mutation.isPending ? "Processing…" : "Post quantities"}
        </button>
      </div>
    </form>
  );
}
