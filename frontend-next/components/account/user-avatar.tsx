"use client";
import { useState } from "react";

export function UserAvatar({
  name,
  avatarUrl,
  className = "h-10 w-10 text-sm",
}: {
  name: string;
  avatarUrl?: string | null;
  className?: string;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "U";
  return (
    <span
      role="img"
      aria-label={`Avatar for ${name}`}
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-sky-200 bg-sky-100 font-bold text-sky-800 dark:border-sky-800 dark:bg-sky-950 dark:text-sky-200 ${className}`}
    >
      {avatarUrl &&
      /^(https?:\/\/|blob:)/i.test(avatarUrl) &&
      failedUrl !== avatarUrl ? (
        <img
          src={avatarUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
          onError={() => setFailedUrl(avatarUrl)}
        />
      ) : (
        <span aria-hidden="true">{initials}</span>
      )}
    </span>
  );
}
