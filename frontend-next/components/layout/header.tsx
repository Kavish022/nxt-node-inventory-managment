"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Bell, Menu, Moon, Sun, Wifi, WifiOff } from "lucide-react";
import { useTheme } from "next-themes";
import { apiClient } from "@/lib/api-client";
import { getSocket } from "@/lib/socket";
import { useAuth } from "@/providers/auth-provider";
import { AccountMenu } from "@/components/account/account-menu";
export function Header({ onMenu }: { onMenu?: () => void }) {
  const { user, hasPermission } = useAuth();
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [connected, setConnected] = useState(false);
  const count = useQuery({
    queryKey: ["notification-count"],
    enabled: hasPermission("notifications:read"),
    queryFn: async () =>
      (
        await apiClient.get("/notifications", {
          params: { unreadOnly: true, limit: 1 },
        })
      ).data.data.pagination.totalItems as number,
  });
  useEffect(() => {
    setMounted(true);
    const socket = getSocket();
    const up = () => setConnected(true);
    const down = () => setConnected(false);
    setConnected(socket.connected);
    socket.on("connect", up);
    socket.on("disconnect", down);
    return () => {
      socket.off("connect", up);
      socket.off("disconnect", down);
    };
  }, [user?.id]);
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 sm:px-8 print:hidden">
      <div className="flex items-center gap-3">
        <button
          className="rounded-lg p-2 lg:hidden"
          onClick={onMenu}
          aria-label="Open navigation"
        >
          <Menu className="h-5 w-5" />
        </button>
        <span className="text-sm font-bold sm:text-base">FlowStock</span>
      </div>
      <div className="flex items-center gap-3">
        <span
          title={
            connected ? "Live updates connected" : "Reconnecting live updates"
          }
          className="hidden items-center gap-1.5 text-xs text-slate-500 sm:flex"
        >
          {connected ? (
            <Wifi className="h-4 w-4 text-emerald-500" />
          ) : (
            <WifiOff className="h-4 w-4 text-amber-500" />
          )}
          {connected ? "Live updates" : "Reconnecting"}
        </span>
        <button
          disabled={!mounted}
          aria-label="Toggle color theme"
          className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-slate-800"
          onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
        >
          {mounted && resolvedTheme === "dark" ? (
            <Sun className="h-5 w-5" />
          ) : (
            <Moon className="h-5 w-5" />
          )}
        </button>
        {hasPermission("notifications:read") && (
          <Link
            href="/notifications"
            aria-label={`Notifications, ${count.data ?? 0} unread`}
            className="relative rounded-lg p-2"
          >
            <Bell className="h-5 w-5" />
            {!!count.data && (
              <span className="absolute -right-1 -top-1 rounded-full bg-rose-600 px-1.5 text-[10px] font-bold text-white">
                {count.data > 99 ? "99+" : count.data}
              </span>
            )}
          </Link>
        )}
        <span className="hidden rounded-md bg-sky-50 px-2 py-1 text-xs font-semibold text-sky-700 dark:bg-sky-950 dark:text-sky-300 sm:inline">
          {user?.role.replaceAll("_", " ")}
        </span>
        <AccountMenu />
      </div>
    </header>
  );
}
