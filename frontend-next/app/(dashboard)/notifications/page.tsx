"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import {
  ErrorMessage,
  RowActionLink,
  Pagination,
  buttonClass,
  panelClass,
  secondaryClass,
} from "@/components/workspace/ui";
type Notice = {
  id: number;
  title: string;
  message: string;
  readAt: string | null;
  createdAt: string;
  payload?: {
    purchaseOrderId?: number;
    salesOrderId?: number;
    productId?: number;
  };
};
export default function NotificationsPage() {
  const cache = useQueryClient();
  const [page, setPage] = useState(1);
  const [unread, setUnread] = useState(false);
  const query = useQuery({
    queryKey: ["notifications", page, unread],
    queryFn: async () =>
      (
        await apiClient.get("/notifications", {
          params: { page, limit: 20, unreadOnly: unread },
        })
      ).data.data as {
        items: Notice[];
        pagination: { totalItems: number; totalPages: number };
      },
  });
  const read = useMutation({
    mutationFn: (id: number | "all") =>
      apiClient.patch(
        id === "all" ? "/notifications/read-all" : `/notifications/${id}/read`,
      ),
    onSuccess: () => {
      cache.invalidateQueries({ queryKey: ["notifications"] });
      cache.invalidateQueries({ queryKey: ["notification-count"] });
    },
  });
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Notifications</h1>
          <p className="mt-1 text-sm text-slate-500">
            Approvals, warehouse updates and stock alerts.
          </p>
        </div>
        <button
          className={buttonClass}
          disabled={read.isPending}
          onClick={() => read.mutate("all")}
        >
          Mark all read
        </button>
      </div>
      <label className="flex gap-2 text-sm">
        <input
          type="checkbox"
          checked={unread}
          onChange={(event) => {
            setUnread(event.target.checked);
            setPage(1);
          }}
        />
        Unread only
      </label>
      <ErrorMessage error={query.error || read.error} />
      <div className={panelClass}>
        {query.isLoading && <p role="status">Loading notifications…</p>}
        {query.data?.items.map((notice) => {
          const href = notice.payload?.purchaseOrderId
            ? `/purchase-orders/${notice.payload.purchaseOrderId}`
            : notice.payload?.salesOrderId
              ? `/sales-orders/${notice.payload.salesOrderId}`
              : "/inventory";
          return (
            <article
              key={notice.id}
              className="flex flex-wrap justify-between gap-4 border-b border-slate-100 py-4 dark:border-slate-800"
            >
              <div>
                <h2 className="font-semibold">
                  {!notice.readAt && (
                    <span className="mr-2 inline-block h-2 w-2 rounded-full bg-sky-500" />
                  )}
                  {notice.title}
                </h2>
                <p className="mt-1 text-sm text-slate-500">{notice.message}</p>
                <p className="mt-1 text-xs text-slate-400">
                  {new Date(notice.createdAt).toLocaleString()}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <RowActionLink href={href}>Open</RowActionLink>
                {!notice.readAt && (
                  <button
                    className={secondaryClass}
                    disabled={read.isPending}
                    onClick={() => read.mutate(notice.id)}
                  >
                    Mark read
                  </button>
                )}
              </div>
            </article>
          );
        })}
        {query.data && !query.data.items.length && (
          <p className="py-8 text-center text-slate-500">
            You’re all caught up.
          </p>
        )}
        {query.data && (
          <Pagination page={page} {...query.data.pagination} onPage={setPage} />
        )}
      </div>
    </div>
  );
}
