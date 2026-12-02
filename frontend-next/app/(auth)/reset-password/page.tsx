"use client";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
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
function ResetForm() {
  const params = useSearchParams();
  const [password, setPassword] = useState("");
  const reset = useMutation({
    mutationFn: () =>
      apiClient.post("/auth/reset-password", {
        token: params.get("token"),
        password,
      }),
  });
  return (
    <main className="mx-auto grid min-h-screen max-w-md content-center px-4">
      <form
        className={`${panelClass} space-y-4`}
        onSubmit={(event) => {
          event.preventDefault();
          reset.mutate();
        }}
      >
        <h1 className="text-xl font-bold">Choose a new password</h1>
        <Field label="New password">
          <input
            className={inputClass}
            required
            type="password"
            minLength={8}
            maxLength={100}
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </Field>
        <ErrorMessage
          error={
            reset.error ||
            (!params.get("token")
              ? "Open the reset link from your email."
              : null)
          }
        />
        {reset.isSuccess && (
          <p role="status" className="text-sm text-emerald-600">
            Password changed. Sign in with your new password.
          </p>
        )}
        <button
          className={buttonClass}
          disabled={reset.isPending || reset.isSuccess || !params.get("token")}
        >
          Reset password
        </button>
        <Link href="/login" className="block text-sm text-sky-600">
          Back to sign in
        </Link>
      </form>
    </main>
  );
}
export default function ResetPassword() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <ResetForm />
    </Suspense>
  );
}
