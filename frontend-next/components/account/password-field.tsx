"use client";
import { useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Field, inputClass } from "@/components/workspace/ui";

export function PasswordField({
  label,
  value,
  onChange,
  autoComplete,
  minLength,
  hint,
  error,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: "current-password" | "new-password";
  minLength?: number;
  hint?: string;
  error?: string;
  disabled?: boolean;
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  return (
    <Field id={id} label={label} required hint={hint} error={error}>
      <div className="relative">
        <input
          id={id}
          className={`${inputClass} pr-12`}
          required
          type={visible ? "text" : "password"}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          autoComplete={autoComplete}
          minLength={minLength}
          maxLength={100}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={
            [hint ? `${id}-hint` : "", error ? `${id}-error` : ""]
              .filter(Boolean)
              .join(" ") || undefined
          }
        />
        <button
          type="button"
          disabled={disabled}
          aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}
          aria-pressed={visible}
          aria-controls={id}
          onClick={() => setVisible((previous) => !previous)}
          className="absolute inset-y-0 right-1 inline-flex w-10 items-center justify-center rounded-md text-slate-500 hover:text-sky-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-slate-400"
        >
          {visible ? (
            <EyeOff aria-hidden="true" className="h-4 w-4" />
          ) : (
            <Eye aria-hidden="true" className="h-4 w-4" />
          )}
        </button>
      </div>
    </Field>
  );
}
