"use client";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { validateField } from "@/lib/form-validation";
import { apiClient } from "@/lib/api-client";
import { roleDescriptions, roleLabel } from "@/lib/roles";
import { useAuth } from "@/providers/auth-provider";
import { UserAvatar } from "@/components/account/user-avatar";
import { PasswordField } from "@/components/account/password-field";
import {
  ErrorMessage,
  Field,
  buttonClass,
  inputClass,
  panelClass,
  secondaryClass,
} from "@/components/workspace/ui";

export default function SettingsPage() {
  const { user, refreshUser, logout } = useAuth();
  const [name, setName] = useState(user?.name || "");
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [nameError, setNameError] = useState("");
  const [avatarError, setAvatarError] = useState("");
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>(
    {},
  );
  const profile = useMutation({
    mutationFn: () =>
      apiClient.patch("/users/me", {
        name: name.trim(),
        avatarUrl: avatarUrl.trim() || null,
      }),
    onSuccess: () => refreshUser(),
  });
  const password = useMutation({
    mutationFn: () =>
      apiClient.post("/auth/change-password", { currentPassword, newPassword }),
    onSuccess: async () => {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      await logout();
    },
  });
  const changePasswordField = (
    field: string,
    update: (value: string) => void,
    value: string,
  ) => {
    update(value);
    setPasswordErrors((previous) => ({
      ...previous,
      [field]: "",
      ...(field === "newPassword" ? { confirmPassword: "" } : {}),
    }));
    password.reset();
  };
  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Account & profile</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Manage your identity, workspace access and sign-in credentials.
        </p>
      </div>
      <section aria-label="Your profile" className={`${panelClass} space-y-5`}>
        <div className="flex flex-wrap items-center gap-4">
          <UserAvatar
            name={user?.name || "User"}
            avatarUrl={user?.avatarUrl}
            className="h-20 w-20 text-2xl"
          />
          <div className="min-w-0">
            <h2 className="break-words text-xl font-bold">{user?.name}</h2>
            <p className="break-all text-sm text-slate-500 dark:text-slate-400">
              {user?.email}
            </p>
            <span className="mt-2 inline-block rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700 dark:bg-sky-950 dark:text-sky-300">
              {roleLabel(user?.role || "VIEWER")}
            </span>
          </div>
        </div>
        <dl className="grid gap-4 border-t border-slate-200 pt-4 text-sm sm:grid-cols-3 dark:border-slate-800">
          <div>
            <dt className="text-slate-500 dark:text-slate-400">
              Account status
            </dt>
            <dd className="mt-1 font-semibold">
              {user?.accountStatus === "ACTIVE"
                ? "Active"
                : user?.accountStatus || "—"}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500 dark:text-slate-400">Member since</dt>
            <dd className="mt-1 font-semibold">
              {user?.createdAt
                ? new Date(user.createdAt).toLocaleDateString(undefined, {
                    year: "numeric",
                    month: "short",
                    day: "numeric",
                  })
                : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500 dark:text-slate-400">
              Workspace role
            </dt>
            <dd className="mt-1 font-semibold">
              {roleLabel(user?.role || "VIEWER")}
            </dd>
          </div>
        </dl>
        <div className="rounded-lg bg-slate-50 p-4 dark:bg-slate-800/60">
          <h3 className="text-sm font-semibold">What your role allows</h3>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {user && roleDescriptions[user.role]}
          </p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            New registrations start as Viewers. Signing in keeps your assigned
            role; an administrator can update your access.
          </p>
        </div>
      </section>
      <form
        aria-label="Edit profile"
        noValidate
        className={`${panelClass} space-y-4`}
        onSubmit={(event) => {
          event.preventDefault();
          const invalidName = validateField(name, {
            label: "Full name",
            required: true,
            minLength: 2,
            maxLength: 120,
          });
          let invalidAvatar = "";
          if (avatarUrl.trim()) {
            try {
              const url = new URL(avatarUrl.trim());
              if (
                !["https:", "http:"].includes(url.protocol) ||
                avatarUrl.trim().length > 500
              )
                invalidAvatar =
                  "Use an HTTP or HTTPS image URL of at most 500 characters.";
            } catch {
              invalidAvatar =
                "Enter a valid image URL, such as https://example.com/avatar.jpg.";
            }
          }
          setNameError(invalidName || "");
          setAvatarError(invalidAvatar);
          if (!invalidName && !invalidAvatar && !profile.isPending)
            profile.mutate();
        }}
      >
        <h2 className="font-bold">Edit profile</h2>
        <Field
          label="Full name"
          required
          hint="2–120 characters; use your display name."
          error={nameError}
        >
          <input
            className={inputClass}
            required
            minLength={2}
            maxLength={120}
            autoComplete="name"
            disabled={profile.isPending}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setNameError("");
              profile.reset();
            }}
          />
        </Field>
        <Field
          label="Avatar image URL"
          required={false}
          hint="An HTTP or HTTPS image link, up to 500 characters. Leave empty to use your initials."
          error={avatarError}
        >
          <input
            type="url"
            className={inputClass}
            maxLength={500}
            placeholder="https://example.com/avatar.jpg"
            value={avatarUrl}
            disabled={profile.isPending}
            onChange={(event) => {
              setAvatarUrl(event.target.value);
              setAvatarError("");
              profile.reset();
            }}
          />
        </Field>
        {avatarUrl && (
          <button
            type="button"
            className={secondaryClass}
            disabled={profile.isPending}
            onClick={() => {
              setAvatarUrl("");
              setAvatarError("");
              profile.reset();
            }}
          >
            Use initials instead
          </button>
        )}
        <ErrorMessage error={profile.error} />
        {profile.isSuccess && (
          <p
            role="status"
            className="text-sm text-emerald-600 dark:text-emerald-400"
          >
            Profile saved.
          </p>
        )}
        <button className={buttonClass} disabled={profile.isPending}>
          {profile.isPending ? "Saving..." : "Save profile"}
        </button>
      </form>
      <form
        aria-label="Change password"
        noValidate
        className={`${panelClass} space-y-4`}
        onSubmit={(event) => {
          event.preventDefault();
          const errors: Record<string, string> = {};
          if (!currentPassword)
            errors.currentPassword = "Enter your current password.";
          if (newPassword.length < 8 || newPassword.length > 100)
            errors.newPassword = "Use 8–100 characters for your new password.";
          else if (newPassword === currentPassword)
            errors.newPassword =
              "Choose a password different from your current password.";
          if (!confirmPassword)
            errors.confirmPassword = "Confirm your new password.";
          else if (confirmPassword !== newPassword)
            errors.confirmPassword = "Passwords do not match.";
          setPasswordErrors(errors);
          if (!Object.keys(errors).length && !password.isPending)
            password.mutate();
        }}
      >
        <h2 className="font-bold">Change password</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          You will be asked to sign in again after changing your password.
        </p>
        <PasswordField
          label="Current password"
          value={currentPassword}
          autoComplete="current-password"
          onChange={(value) =>
            changePasswordField("currentPassword", setCurrentPassword, value)
          }
          error={passwordErrors.currentPassword}
          disabled={password.isPending}
        />
        <PasswordField
          label="New password"
          value={newPassword}
          autoComplete="new-password"
          minLength={8}
          hint="8–100 characters. Use a unique password."
          onChange={(value) =>
            changePasswordField("newPassword", setNewPassword, value)
          }
          error={passwordErrors.newPassword}
          disabled={password.isPending}
        />
        <PasswordField
          label="Confirm new password"
          value={confirmPassword}
          autoComplete="new-password"
          onChange={(value) =>
            changePasswordField("confirmPassword", setConfirmPassword, value)
          }
          error={passwordErrors.confirmPassword}
          disabled={password.isPending}
        />
        <ErrorMessage error={password.error} />
        <button className={buttonClass} disabled={password.isPending}>
          {password.isPending ? "Changing password..." : "Change password"}
        </button>
      </form>
    </div>
  );
}
