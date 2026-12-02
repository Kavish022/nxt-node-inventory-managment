"use client";

import React, { useState } from "react";
import { usePathname } from "next/navigation";
import { LiveSync } from "@/components/layout/live-sync";
import { Sidebar } from "@/components/layout/sidebar";
import { Header } from "@/components/layout/header";
import { useAuth } from "@/providers/auth-provider";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { isLoading, user, hasPermission } = useAuth();
  const [navigationOpen, setNavigationOpen] = useState(false);
  const pathname = usePathname();
  const section = pathname.split("/")[1];
  const routePermissions: Record<string, string> = {
    dashboard: "dashboard:read",
    products: "products:read",
    categories: "categories:read",
    inventory: "inventory:read",
    warehouses: "warehouses:read",
    suppliers: "suppliers:read",
    customers: "customers:read",
    "purchase-orders": "purchase-orders:read",
    "sales-orders": "sales-orders:read",
    reports: "reports:read",
    notifications: "notifications:read",
    users: "users:read",
  };
  const permitted =
    !routePermissions[section] || hasPermission(routePermissions[section]);

  if (isLoading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-4 border-sky-600 border-t-transparent" />
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
            Authenticating session...
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return null; // AuthProvider will redirect to /login
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 transition-colors">
      <LiveSync />
      <Sidebar open={navigationOpen} onClose={() => setNavigationOpen(false)} />
      <div className="lg:pl-64 flex flex-col min-h-screen print:pl-0">
        <Header onMenu={() => setNavigationOpen(true)} />
        <main className="flex-1 p-4 sm:p-8 text-slate-900 dark:text-slate-100">
          {permitted ? (
            children
          ) : (
            <div role="alert" className="rounded-xl border p-6">
              <h1 className="font-bold">Access restricted</h1>
              <p className="mt-2 text-sm text-slate-500">
                Your role does not have access to this section.
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
