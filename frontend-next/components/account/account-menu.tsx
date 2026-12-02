"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, LogOut, Settings, ShieldCheck } from "lucide-react";
import { useAuth } from "@/providers/auth-provider";
import { UserAvatar } from "./user-avatar";
import { roleLabel } from "@/lib/roles";

export function AccountMenu() {
  const { user, hasPermission, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  if (!user) return null;
  const linkClass =
    "flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:hover:bg-slate-800";
  return (
    <div
      ref={container}
      className="relative"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setOpen(false);
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-label="Open account menu"
        aria-expanded={open}
        aria-controls="account-navigation"
        className="flex items-center gap-2 rounded-full p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
        onClick={() => setOpen((previous) => !previous)}
      >
        <UserAvatar
          name={user.name}
          avatarUrl={user.avatarUrl}
          className="h-9 w-9 text-xs"
        />
        <ChevronDown aria-hidden="true" className="h-4 w-4 text-slate-500" />
      </button>
      {open && (
        <nav
          id="account-navigation"
          aria-label="Account menu"
          className="absolute right-0 z-50 mt-3 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900"
        >
          <div className="mb-2 border-b border-slate-200 px-3 py-3 dark:border-slate-700">
            <p className="truncate font-semibold">{user.name}</p>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              {user.email}
            </p>
            <p className="mt-1 text-xs font-semibold text-sky-600 dark:text-sky-400">
              {roleLabel(user.role)}
            </p>
          </div>
          <Link
            href="/settings"
            className={linkClass}
            onClick={() => setOpen(false)}
          >
            <Settings aria-hidden="true" className="h-4 w-4" />
            My profile
          </Link>
          {hasPermission("users:read") && (
            <Link
              href="/users"
              className={linkClass}
              onClick={() => setOpen(false)}
            >
              <ShieldCheck aria-hidden="true" className="h-4 w-4" />
              Users & roles
            </Link>
          )}
          <button
            type="button"
            className={`${linkClass} w-full text-rose-600 dark:text-rose-400`}
            onClick={() => {
              setOpen(false);
              void logout();
            }}
          >
            <LogOut aria-hidden="true" className="h-4 w-4" />
            Sign out
          </button>
        </nav>
      )}
    </div>
  );
}
