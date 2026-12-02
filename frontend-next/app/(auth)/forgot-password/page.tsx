"use client";
import { useState } from "react";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import {
  ErrorMessage,
  Field,
  buttonClass,
  inputClass,
  panelClass,
} from "@/components/workspace/ui";
export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const send = useMutation({
    mutationFn: () => apiClient.post("/auth/forgot-password", { email }),
  });
  return (
    <main className="mx-auto grid min-h-screen max-w-md content-center px-4">
      <form
        className={`${panelClass} space-y-4`}
        onSubmit={(event) => {
          event.preventDefault();
          send.mutate();
        }}
      >
        <h1 className="text-xl font-bold">Reset your password</h1>
        <p className="text-sm text-slate-500">
          Enter your account email to request a reset link.
        </p>
        <Field label="Email">
          <input
            className={inputClass}
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </Field>
        <ErrorMessage error={send.error} />
        {send.isSuccess && (
          <p role="status" className="text-sm text-emerald-600">
            If the account exists, a reset link has been requested. Check your
            email.
          </p>
        )}
        <button className={buttonClass} disabled={send.isPending}>
          Request reset link
        </button>
        <Link href="/login" className="block text-sm text-sky-600">
          Back to sign in
        </Link>
      </form>
    </main>
  );
}
