"use client";
import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Camera, Upload } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { extractFieldErrors } from "@/lib/api-errors";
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

function validateAvatarUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  try {
    const url = new URL(trimmed);
    if (!["https:", "http:"].includes(url.protocol) || trimmed.length > 500) {
      return "Use an HTTP or HTTPS image URL of at most 500 characters.";
    }
    return "";
  } catch {
    return "Enter a valid image URL, such as https://example.com/avatar.jpg.";
  }
}

export default function SettingsPage() {
  const { user, refreshUser, logout } = useAuth();
  const [name, setName] = useState(user?.name || "");
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [jobTitle, setJobTitle] = useState(user?.jobTitle || "");
  const [department, setDepartment] = useState(user?.department || "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({});
  const [avatarError, setAvatarError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>(
    {},
  );
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const uploadAvatarMutation = useMutation({
    mutationFn: (file: File) => {
      const formData = new FormData();
      formData.append("avatar", file);
      return apiClient.post("/users/me/avatar", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
    },
    onSuccess: async () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setSelectedFile(null);
      setPreviewUrl(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      await refreshUser();
    },
  });

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setAvatarError("Please choose a JPG, PNG, or WebP image.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setAvatarError("Image must be 2 MB or smaller.");
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setAvatarError("");
    avatarMutation.reset();
    uploadAvatarMutation.reset();
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };
  useEffect(() => {
    if (user) {
      setName(user.name || "");
      setAvatarUrl(user.avatarUrl || "");
      setPhone(user.phone || "");
      setJobTitle(user.jobTitle || "");
      setDepartment(user.department || "");
    }
  }, [user]);

  const avatarMutation = useMutation({
    mutationFn: (nextAvatarUrl: string | null) =>
      apiClient.patch("/users/me", {
        avatarUrl: nextAvatarUrl,
      }),
    onSuccess: () => {
      setProfileErrors({});
      return refreshUser();
    },
    onError: (err) => setProfileErrors(extractFieldErrors(err)),
  });

  const profile = useMutation({
    mutationFn: () =>
      apiClient.patch("/users/me", {
        name: name.trim(),
        phone: phone.trim() || null,
        jobTitle: jobTitle.trim() || null,
        department: department.trim() || null,
      }),
    onSuccess: () => {
      setProfileErrors({});
      return refreshUser();
    },
    onError: (err) => setProfileErrors(extractFieldErrors(err)),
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
    <div className="w-full space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Account & profile</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Manage your identity, workspace access and sign-in credentials.
        </p>
      </div>

      {/* Parent Container: Left (User Details & Picture) + Right (Edit Profile & Change Password) */}
      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
        {/* Left Container */}
        <section
          aria-label="Your profile"
          className={`${panelClass} flex h-full flex-col gap-6 lg:col-span-5`}
        >
          <div className="flex flex-wrap items-center gap-4">
            <div className="relative">
              <UserAvatar
                name={user?.name || "User"}
                avatarUrl={previewUrl || avatarUrl.trim() || user?.avatarUrl}
                className="h-24 w-24 text-2xl"
              />
              <button
                type="button"
                aria-label="Choose profile picture"
                onClick={() => fileInputRef.current?.click()}
                className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Camera className="h-4 w-4" />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={handleFileSelect}
              />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="break-words text-xl font-bold">{user?.name}</h2>
              <p className="break-all text-sm text-slate-500 dark:text-slate-400">
                {user?.email}
              </p>
              <span className="mt-2 inline-block rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700 dark:bg-sky-950 dark:text-sky-300">
                {roleLabel(user?.role || "VIEWER")}
              </span>
            </div>
          </div>

          {/* Update Profile Picture */}
          <form
            aria-label="Update profile picture"
            noValidate
            className="space-y-3 border-t border-slate-200 pt-5 dark:border-slate-800"
            onSubmit={(event) => {
              event.preventDefault();
              const invalidAvatar = validateAvatarUrl(avatarUrl);
              setAvatarError(invalidAvatar);
              if (!invalidAvatar && !avatarMutation.isPending) {
                avatarMutation.mutate(avatarUrl.trim() || null);
              }
            }}
          >
            <h3 className="text-sm font-semibold">Update profile picture</h3>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className={secondaryClass}
                disabled={uploadAvatarMutation.isPending || avatarMutation.isPending}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-4 w-4" />
                {selectedFile ? "Change selected image" : "Choose image"}
              </button>
              {selectedFile && (
                <button
                  type="button"
                  className={buttonClass}
                  disabled={uploadAvatarMutation.isPending}
                  onClick={() => uploadAvatarMutation.mutate(selectedFile)}
                >
                  {uploadAvatarMutation.isPending ? "Uploading..." : "Upload picture"}
                </button>
              )}
            </div>
            {selectedFile && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Selected: <span className="font-medium">{selectedFile.name}</span> (
                {(selectedFile.size / 1024).toFixed(0)} KB)
              </p>
            )}
            <Field
              label="Or paste image URL"
              required={false}
              hint="JPG, PNG, or WebP up to 2 MB, or an HTTP/HTTPS image link."
              error={avatarError}
            >
              <input
                ref={avatarInputRef}
                type="url"
                className={inputClass}
                maxLength={500}
                placeholder="https://example.com/avatar.jpg"
                value={avatarUrl}
                disabled={avatarMutation.isPending || uploadAvatarMutation.isPending}
                onChange={(event) => {
                  setAvatarUrl(event.target.value);
                  setAvatarError("");
                  avatarMutation.reset();
                  uploadAvatarMutation.reset();
                }}
              />
            </Field>
            <ErrorMessage error={uploadAvatarMutation.error || avatarMutation.error} />
            {(uploadAvatarMutation.isSuccess || avatarMutation.isSuccess) && (
              <p
                role="status"
                className="text-sm text-emerald-600 dark:text-emerald-400"
              >
                Profile picture updated.
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                className={buttonClass}
                disabled={avatarMutation.isPending || uploadAvatarMutation.isPending}
              >
                {avatarMutation.isPending ? "Updating..." : "Save URL"}
              </button>
              {(avatarUrl || user?.avatarUrl || selectedFile) && (
                <button
                  type="button"
                  className={secondaryClass}
                  disabled={avatarMutation.isPending || uploadAvatarMutation.isPending}
                  onClick={() => {
                    if (previewUrl) URL.revokeObjectURL(previewUrl);
                    setSelectedFile(null);
                    setPreviewUrl(null);
                    if (fileInputRef.current) fileInputRef.current.value = "";
                    setAvatarUrl("");
                    setAvatarError("");
                    avatarMutation.mutate(null);
                  }}
                >
                  Use initials instead
                </button>
              )}
            </div>
          </form>

          {/* Other User Information */}
          <dl className="grid grid-cols-1 gap-4 border-t border-slate-200 pt-5 text-sm sm:grid-cols-2 dark:border-slate-800">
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
              <dt className="text-slate-500 dark:text-slate-400">
                Member since
              </dt>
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
            <div>
              <dt className="text-slate-500 dark:text-slate-400">
                Email address
              </dt>
              <dd className="mt-1 break-all font-semibold">
                {user?.email || "—"}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">
                Job title
              </dt>
              <dd className="mt-1 font-semibold">
                {user?.jobTitle || "—"}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">
                Department
              </dt>
              <dd className="mt-1 font-semibold">
                {user?.department || "—"}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">
                Phone number
              </dt>
              <dd className="mt-1 font-semibold">
                {user?.phone || "—"}
              </dd>
            </div>
          </dl>

          <div className="mt-auto rounded-lg bg-slate-50 p-4 dark:bg-slate-800/60">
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

        {/* Right Container (Single Unified Card) */}
        <div className={`${panelClass} flex h-full flex-col gap-6 lg:col-span-7`}>
          <form
            aria-label="Edit profile"
            noValidate
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              setProfileErrors({});
              if (!event.currentTarget.reportValidity()) return;
              if (!profile.isPending) profile.mutate();
            }}
          >
            <div>
              <h2 className="text-lg font-bold">Edit profile</h2>
              <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                Update your display name across the workspace.
              </p>
            </div>
            <Field
              label="Full name"
              required
              hint="2–120 characters; use your display name."
              error={profileErrors.name}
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
                  setProfileErrors((prev) => ({ ...prev, name: "" }));
                  profile.reset();
                }}
              />
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Job title" required={false} error={profileErrors.jobTitle}>
                <input
                  className={inputClass}
                  minLength={2}
                  maxLength={120}
                  placeholder="e.g. Warehouse Lead"
                  disabled={profile.isPending}
                  value={jobTitle}
                  onChange={(event) => {
                    setJobTitle(event.target.value);
                    setProfileErrors((prev) => ({ ...prev, jobTitle: "" }));
                    profile.reset();
                  }}
                />
              </Field>
              <Field label="Department" required={false} error={profileErrors.department}>
                <input
                  className={inputClass}
                  minLength={2}
                  maxLength={120}
                  placeholder="e.g. Outbound Logistics"
                  disabled={profile.isPending}
                  value={department}
                  onChange={(event) => {
                    setDepartment(event.target.value);
                    setProfileErrors((prev) => ({ ...prev, department: "" }));
                    profile.reset();
                  }}
                />
              </Field>
            </div>
            <Field
              label="Phone number"
              required={false}
              hint="Include country code, e.g. +1 555 0199"
              error={profileErrors.phone}
            >
              <input
                type="tel"
                className={inputClass}
                maxLength={20}
                placeholder="+1 555 0199"
                disabled={profile.isPending}
                value={phone}
                onChange={(event) => {
                  setPhone(event.target.value);
                  setProfileErrors((prev) => ({ ...prev, phone: "" }));
                  profile.reset();
                }}
              />
            </Field>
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
            className="flex flex-1 flex-col justify-between gap-4 border-t border-slate-200 pt-6 dark:border-slate-800"
            onSubmit={(event) => {
              event.preventDefault();
              const errors: Record<string, string> = {};
              if (!currentPassword)
                errors.currentPassword = "Enter your current password.";
              if (newPassword.length < 8 || newPassword.length > 100)
                errors.newPassword =
                  "Use 8–100 characters for your new password.";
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
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-bold">Change password</h2>
                <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                  You will be asked to sign in again after changing your password.
                </p>
              </div>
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
            </div>
            <div>
              <button className={buttonClass} disabled={password.isPending}>
                {password.isPending ? "Changing password..." : "Change password"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
