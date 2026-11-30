"use client";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { validateField } from "@/lib/form-validation";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/providers/auth-provider";
import {
  ErrorMessage,
  Field,
  buttonClass,
  inputClass,
  panelClass,
} from "@/components/workspace/ui";
export default function SettingsPage() {
  const { user, refreshUser, logout } = useAuth();
  const [name, setName] = useState(user?.name || "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [nameError, setNameError] = useState("");
  const profile = useMutation({
    mutationFn: () => apiClient.patch("/users/me", { name }),
    onSuccess: () => refreshUser(),
  });
  const password = useMutation({
    mutationFn: () =>
      apiClient.post("/auth/change-password", { currentPassword, newPassword }),
    onSuccess: () => logout(),
  });
  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Account settings</h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage your profile and sign-in credentials.
        </p>
      </div>
      <form
        className={`${panelClass} space-y-4`}
        onSubmit={(event) => {
          event.preventDefault();
          const invalid = validateField(name, {
            label: "Full name",
            required: true,
            minLength: 2,
            maxLength: 120,
          });
          setNameError(invalid || "");
          if (!invalid) profile.mutate();
        }}
      >
        <h2 className="font-bold">Profile</h2>
        <p className="text-sm text-slate-500">
          {user?.email} · {user?.role.replaceAll("_", " ")}
        </p>
        <Field
          label="Full name"
          required
          hint="2?120 characters; use your display name."
          error={nameError}
        >
          <input
            className={inputClass}
            required
            minLength={2}
            maxLength={120}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (nameError)
                setNameError(
                  validateField(event.target.value, {
                    label: "Full name",
                    required: true,
                    minLength: 2,
                    maxLength: 120,
                  }) || "",
                );
            }}
          />
        </Field>
        <ErrorMessage error={profile.error} />
        {profile.isSuccess && (
          <p role="status" className="text-sm text-emerald-600">
            Profile saved.
          </p>
        )}
        <button className={buttonClass} disabled={profile.isPending}>
          Save profile
        </button>
      </form>
      <form
        className={`${panelClass} space-y-4`}
        onSubmit={(event) => {
          event.preventDefault();
          password.mutate();
        }}
      >
        <h2 className="font-bold">Change password</h2>
        <p className="text-sm text-slate-500">
          You will be asked to sign in again after changing your password.
        </p>
        <Field label="Current password" required>
          <input
            className={inputClass}
            required
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
          />
        </Field>
        <Field
          label="New password"
          required
          hint="8?100 characters. Use a unique password."
        >
          <input
            className={inputClass}
            required
            type="password"
            minLength={8}
            maxLength={100}
            autoComplete="new-password"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
          />
        </Field>
        <ErrorMessage error={password.error} />
        <button className={buttonClass} disabled={password.isPending}>
          Change password
        </button>
      </form>
    </div>
  );
}
