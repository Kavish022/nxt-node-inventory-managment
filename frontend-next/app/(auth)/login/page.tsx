"use client";

import React, { useRef, useState } from "react";
import axios from "axios";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/providers/auth-provider";
import { validateField } from "@/lib/form-validation";
import {
  Boxes,
  ShieldCheck,
  Warehouse,
  User,
  AlertCircle,
  ArrowRight,
  UserPlus,
  LogIn,
} from "lucide-react";

type AuthField = "name" | "email" | "password" | "confirmPassword";
type FieldErrors = Partial<Record<AuthField, string>>;
const authInputClass =
  "w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 aria-[invalid=true]:border-rose-500 disabled:opacity-60";

export default function LoginPage() {
  const { login, register } = useAuth();
  const options = useQuery({
    queryKey: ["auth-options"],
    queryFn: async () =>
      (await apiClient.get("/auth/options")).data.data as {
        registrationEnabled: boolean;
        passwordRecoveryEnabled: boolean;
      },
  });
  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const formRef = useRef<HTMLFormElement>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clearFieldError = (field: AuthField) => {
    setFieldErrors((previous) => ({
      ...previous,
      [field]: undefined,
      ...(field === "password" ? { confirmPassword: undefined } : {}),
    }));
    setError(null);
  };
  const showFieldErrors = (errors: FieldErrors) => {
    setFieldErrors(errors);
    const first = ["name", "email", "password", "confirmPassword"].find(
      (key) => errors[key as AuthField],
    );
    if (first)
      requestAnimationFrame(() =>
        (
          formRef.current?.elements.namedItem(first) as HTMLInputElement | null
        )?.focus(),
      );
  };
  const changeMode = (registering: boolean) => {
    setIsRegister(registering);
    setError(null);
    setFieldErrors({});
    setConfirmPassword("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError(null);
    const errors: FieldErrors = {
      email: validateField(email, {
        label: "Email address",
        required: true,
        type: "email",
        maxLength: 255,
      }),
    };
    if (!password) errors.password = "Password is required.";
    else if (password.length > 100)
      errors.password = "Use at most 100 characters for your password.";
    if (isRegister) {
      errors.name = validateField(name, {
        label: "Full name",
        required: true,
        minLength: 2,
        maxLength: 120,
      });
      if (password.length < 8)
        errors.password = "Use at least 8 characters for your password.";
      if (!confirmPassword)
        errors.confirmPassword = "Please confirm your password.";
      else if (password !== confirmPassword)
        errors.confirmPassword = "Passwords do not match.";
      if (!options.data?.registrationEnabled) {
        setError(
          "Account creation is currently unavailable. Please try again later or sign in.",
        );
        return;
      }
    }
    if (Object.values(errors).some(Boolean)) {
      showFieldErrors(errors);
      return;
    }
    setFieldErrors({});
    setLoading(true);

    try {
      if (isRegister) {
        await register(name.trim(), email.trim().toLowerCase(), password);
      } else {
        await login(email.trim(), password);
      }
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        const details = err.response?.data?.details;
        const errors: FieldErrors = {};
        if (Array.isArray(details)) {
          for (const detail of details) {
            if (
              ["name", "email", "password"].includes(detail.path) &&
              typeof detail.message === "string"
            ) {
              errors[detail.path as AuthField] = detail.message;
            }
          }
        }
        if (isRegister && err.response?.status === 409) {
          errors.email =
            "An account already uses this email. Sign in or use another email.";
        }
        showFieldErrors(errors);
      }
      const msg =
        (
          err as {
            response?: { data?: { message?: string } };
            message?: string;
          }
        )?.response?.data?.message ||
        (err as Error)?.message ||
        "Authentication failed. Please check your inputs or try again.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const quickLoginAs = async (userEmail: string, userPass: string) => {
    setFieldErrors({});
    setEmail(userEmail);
    setPassword(userPass);
    setError(null);
    setLoading(true);
    try {
      await login(userEmail, userPass);
    } catch (err: unknown) {
      const msg =
        (
          err as {
            response?: { data?: { message?: string } };
            message?: string;
          }
        )?.response?.data?.message ||
        (err as Error)?.message ||
        "Authentication failed.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen w-full bg-slate-900">
      {/* Left Marketing / System Info Panel */}
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-between p-12 bg-gradient-to-br from-slate-900 via-slate-800 to-sky-950 text-white border-r border-slate-800">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-500 shadow-lg shadow-sky-500/30">
              <Boxes className="h-6 w-6 text-white" />
            </div>
            <span className="text-2xl font-bold tracking-tight">
              FlowStock Enterprise
            </span>
          </div>
          <p className="mt-2 text-sm text-slate-400">
            Inventory, procurement and order fulfillment in one workspace.
          </p>
        </div>

        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-700/60 bg-slate-800/40 p-6 backdrop-blur">
            <h3 className="font-semibold text-lg text-white">
              Real-Time Logistics & Stock Reconciliation
            </h3>
            <p className="mt-2 text-sm text-slate-300 leading-relaxed">
              Equipped with transaction-safe stock decrements, decimal-precision
              monetary accounting, automated purchase/sales order fulfillment,
              and live WebSocket telemetry.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-3 text-xs text-slate-400">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                Live WebSocket Stream
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-sky-400" />
                Prisma MySQL Engine
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-indigo-400" />
                Role-Based Access Control
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-amber-400" />
                HttpOnly Secure Session
              </div>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-500">
          © 2026 FlowStock. All rights reserved.
        </p>
      </div>

      {/* Right Form Card */}
      <div className="flex flex-1 items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-md space-y-6 bg-white dark:bg-slate-900 p-8 rounded-2xl shadow-2xl border border-slate-100 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2 lg:hidden mb-4">
              <Boxes className="h-6 w-6 text-sky-600" />
              <span className="text-xl font-bold text-slate-900 dark:text-white">
                FlowStock
              </span>
            </div>

            {/* Tab Switcher */}
            <div className="flex rounded-lg bg-slate-100 dark:bg-slate-800 p-1 mb-6">
              <button
                type="button"
                disabled={loading}
                aria-pressed={!isRegister}
                onClick={() => changeMode(false)}
                className={`flex-1 flex items-center justify-center gap-2 py-2 text-sm font-semibold rounded-md transition ${
                  !isRegister
                    ? "bg-white dark:bg-slate-900 text-sky-600 dark:text-sky-400 shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                }`}
              >
                <LogIn className="h-4 w-4" />
                <span>Sign In</span>
              </button>
              <button
                type="button"
                disabled={loading}
                aria-pressed={isRegister}
                onClick={() => changeMode(true)}
                className={`flex-1 flex items-center justify-center gap-2 py-2 text-sm font-semibold rounded-md transition ${
                  isRegister
                    ? "bg-white dark:bg-slate-900 text-sky-600 dark:text-sky-400 shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                }`}
              >
                <UserPlus className="h-4 w-4" />
                <span>Create Account</span>
              </button>
            </div>

            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
              {isRegister ? "Create an account" : "Sign in to your account"}
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {isRegister
                ? "New accounts start with read-only Viewer access."
                : "Enter your credentials or use 1-click demo login"}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 p-3 text-sm text-rose-700 dark:text-rose-300"
            >
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-500" />
              <span>{error}</span>
            </div>
          )}

          {isRegister && options.isPending && (
            <p role="status" className="text-sm text-slate-500">
              Checking account availability...
            </p>
          )}
          {isRegister && options.isError && (
            <div
              role="alert"
              className="text-sm text-rose-600 dark:text-rose-400"
            >
              Could not check account availability.{" "}
              <button
                type="button"
                className="font-semibold underline"
                onClick={() => void options.refetch()}
              >
                Retry
              </button>
            </div>
          )}
          {isRegister && options.data?.registrationEnabled === false && (
            <p
              role="status"
              className="text-sm text-slate-500 dark:text-slate-400"
            >
              Account creation is currently closed. Please sign in or contact
              the workspace administrator.
            </p>
          )}

          <form
            ref={formRef}
            noValidate
            onSubmit={handleSubmit}
            className="space-y-4"
            aria-label={isRegister ? "Create account" : "Sign in"}
          >
            {isRegister && (
              <div>
                <label
                  htmlFor="auth-name"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1"
                >
                  Full Name
                </label>
                <input
                  id="auth-name"
                  name="name"
                  autoComplete="name"
                  disabled={loading}
                  aria-invalid={Boolean(fieldErrors.name)}
                  aria-describedby={
                    fieldErrors.name ? "auth-name-error" : undefined
                  }
                  type="text"
                  required
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    clearFieldError("name");
                  }}
                  placeholder="John Doe"
                  minLength={2}
                  maxLength={120}
                  className={authInputClass}
                />
                {fieldErrors.name && (
                  <p
                    id="auth-name-error"
                    role="alert"
                    className="mt-1 text-xs text-rose-600 dark:text-rose-400"
                  >
                    {fieldErrors.name}
                  </p>
                )}
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1"
              >
                Email Address
              </label>
              <input
                id="auth-email"
                name="email"
                autoComplete="email"
                disabled={loading}
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={
                  fieldErrors.email ? "auth-email-error" : undefined
                }
                type="email"
                maxLength={255}
                required
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  clearFieldError("email");
                }}
                placeholder="name@company.com"
                className={authInputClass}
              />
              {fieldErrors.email && (
                <p
                  id="auth-email-error"
                  role="alert"
                  className="mt-1 text-xs text-rose-600 dark:text-rose-400"
                >
                  {fieldErrors.email}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1"
              >
                Password
              </label>
              <input
                id="auth-password"
                name="password"
                autoComplete={isRegister ? "new-password" : "current-password"}
                disabled={loading}
                aria-invalid={Boolean(fieldErrors.password)}
                aria-describedby={
                  [
                    isRegister ? "auth-password-hint" : "",
                    fieldErrors.password ? "auth-password-error" : "",
                  ]
                    .filter(Boolean)
                    .join(" ") || undefined
                }
                type="password"
                required
                minLength={isRegister ? 8 : 1}
                maxLength={100}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  clearFieldError("password");
                }}
                placeholder="••••••••••••"
                className={authInputClass}
              />
              {isRegister && (
                <p
                  id="auth-password-hint"
                  className="mt-1 text-xs text-slate-500 dark:text-slate-400"
                >
                  Use 8–100 characters.
                </p>
              )}
              {fieldErrors.password && (
                <p
                  id="auth-password-error"
                  role="alert"
                  className="mt-1 text-xs text-rose-600 dark:text-rose-400"
                >
                  {fieldErrors.password}
                </p>
              )}
            </div>

            {isRegister && (
              <div>
                <label
                  htmlFor="auth-confirm-password"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1"
                >
                  Confirm Password
                </label>
                <input
                  id="auth-confirm-password"
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  required
                  disabled={loading}
                  maxLength={100}
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    clearFieldError("confirmPassword");
                  }}
                  aria-invalid={Boolean(fieldErrors.confirmPassword)}
                  aria-describedby={
                    fieldErrors.confirmPassword
                      ? "auth-confirm-password-error"
                      : undefined
                  }
                  className={authInputClass}
                />
                {fieldErrors.confirmPassword && (
                  <p
                    id="auth-confirm-password-error"
                    role="alert"
                    className="mt-1 text-xs text-rose-600 dark:text-rose-400"
                  >
                    {fieldErrors.confirmPassword}
                  </p>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={
                loading || (isRegister && !options.data?.registrationEnabled)
              }
              className="w-full flex items-center justify-center gap-2 rounded-lg bg-sky-600 py-2.5 text-sm font-semibold text-white shadow-md shadow-sky-600/20 transition hover:bg-sky-700 disabled:opacity-50"
            >
              <span>
                {loading
                  ? "Processing..."
                  : isRegister
                    ? "Create Account"
                    : "Sign In"}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* Quick 1-Click Demo Section (Only on Sign In tab) */}
          {!isRegister && options.data?.passwordRecoveryEnabled && (
            <Link
              className="mt-4 block text-center text-sm font-medium text-sky-600"
              href="/forgot-password"
            >
              Forgot your password?
            </Link>
          )}
          {!isRegister && (
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  1-Click Instant Login
                </p>
                <span className="text-[10px] text-sky-600 dark:text-sky-400 font-medium bg-sky-50 dark:bg-sky-950/60 px-2 py-0.5 rounded-full">
                  Click to enter
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() =>
                    quickLoginAs("admin@inventory.com", "Admin@123456")
                  }
                  className="flex flex-col items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 p-2.5 text-center text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-slate-800 hover:border-sky-300 transition"
                >
                  <ShieldCheck className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                  <span className="font-semibold">Super Admin</span>
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={() =>
                    quickLoginAs("manager@inventory.com", "Manager@123456")
                  }
                  className="flex flex-col items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 p-2.5 text-center text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-indigo-50 dark:hover:bg-slate-800 hover:border-indigo-300 transition"
                >
                  <Warehouse className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  <span className="font-semibold">Lead Mgr</span>
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={() =>
                    quickLoginAs("staff@inventory.com", "Staff@123456")
                  }
                  className="flex flex-col items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 p-2.5 text-center text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-slate-800 hover:border-emerald-300 transition"
                >
                  <User className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span className="font-semibold">Staff Assoc</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
