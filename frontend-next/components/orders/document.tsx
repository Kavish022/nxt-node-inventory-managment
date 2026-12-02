"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import {
  ErrorMessage,
  panelClass,
  secondaryClass,
} from "@/components/workspace/ui";
type GoodsDocument = {
  id: number;
  receiptNumber?: string;
  fulfillmentNo?: string;
  returnNumber?: string;
  createdAt: string;
  notes?: string;
  reason?: string;
  items: Array<{ productId: number; quantity: string }>;
};
type Order = {
  orderNumber: string;
  warehouse: { name: string; address?: string };
  supplier?: { name: string };
  customer?: { name: string };
  items: Array<{ productId: number; product: { name: string; sku: string } }>;
  receipts?: GoodsDocument[];
  fulfillments?: GoodsDocument[];
  returns?: GoodsDocument[];
};
export function OrderDocument({
  kind,
  id,
  documentId,
}: {
  kind: "purchase" | "sales";
  id: string;
  documentId: string;
}) {
  const path = kind === "purchase" ? "/purchase-orders" : "/sales-orders";
  const query = useQuery({
    queryKey: [`${kind}-order`, id],
    queryFn: async () =>
      (await apiClient.get(`${path}/${id}`)).data.data as Order,
  });
  if (query.isLoading) return <p role="status">Loading document…</p>;
  if (!query.data) return <ErrorMessage error={query.error} />;
  const [type, documentNumber] = documentId.split("-");
  const order = query.data;
  const documents =
    type === "receipt"
      ? order.receipts
      : type === "dispatch"
        ? order.fulfillments
        : type === "return"
          ? order.returns
          : [];
  const document = documents?.find(
    (item) => item.id === Number(documentNumber),
  );
  if (!document)
    return <ErrorMessage error="Document not found on this order." />;
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex justify-between print:hidden">
        <Link href={`${path}/${id}`} className="text-sm text-sky-600">
          ← Back to order
        </Link>
        <button className={secondaryClass} onClick={() => window.print()}>
          Print / save PDF
        </button>
      </div>
      <article
        className={`${panelClass} space-y-6 print:border-0 print:shadow-none`}
      >
        <header className="flex flex-wrap justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-sky-600">
              FlowStock
            </p>
            <h1 className="mt-2 text-2xl font-bold">
              {type === "receipt"
                ? "Goods receipt"
                : type === "dispatch"
                  ? "Dispatch note"
                  : "Sales return"}
            </h1>
            <p className="mt-1 font-mono text-sm">
              {document.receiptNumber ||
                document.fulfillmentNo ||
                document.returnNumber}
            </p>
          </div>
          <p className="text-sm text-slate-500">
            {new Date(document.createdAt).toLocaleString()}
          </p>
        </header>
        <dl className="grid gap-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-slate-500">Order</dt>
            <dd className="mt-1 font-semibold">{order.orderNumber}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Partner</dt>
            <dd className="mt-1 font-semibold">
              {order.supplier?.name || order.customer?.name}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Warehouse</dt>
            <dd className="mt-1 font-semibold">{order.warehouse.name}</dd>
          </div>
        </dl>
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b">
              <th className="py-3">SKU</th>
              <th className="py-3">Product</th>
              <th className="py-3 text-right">Quantity</th>
            </tr>
          </thead>
          <tbody>
            {document.items.map((item) => {
              const product = order.items.find(
                (line) => line.productId === item.productId,
              )?.product;
              return (
                <tr className="border-b border-slate-100" key={item.productId}>
                  <td className="py-3">{product?.sku}</td>
                  <td className="py-3">{product?.name || item.productId}</td>
                  <td className="py-3 text-right">{Number(item.quantity)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="whitespace-pre-wrap text-sm">
          {document.notes || document.reason}
        </p>
        <p className="border-t pt-4 text-xs text-slate-500">
          Operational goods record. This document is not a payment receipt or
          tax invoice.
        </p>
      </article>
    </div>
  );
}
