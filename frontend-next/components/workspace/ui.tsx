"use client";

import {
  useEffect,
  useRef,
  useState,
  useId,
  isValidElement,
  cloneElement,
  ReactNode,
  ReactElement,
  InputHTMLAttributes,
} from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { paymentError } from "@/lib/payments";
import axios from "axios";
import Link from "next/link";
import {
  Eye,
  Pencil,
  Archive,
  History,
  Plus,
  ExternalLink,
} from "lucide-react";

export const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500 aria-[invalid=true]:border-rose-500 aria-[invalid=true]:focus:ring-rose-500 disabled:opacity-50";
export const buttonClass =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50 disabled:cursor-not-allowed";
export const secondaryClass =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800 disabled:opacity-50";
export const panelClass =
  "rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900";

export const rowActionClass =
  "inline-flex min-h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 disabled:cursor-not-allowed disabled:opacity-50";
export const rowActionIcons = {
  view: Eye,
  edit: Pencil,
  archive: Archive,
  history: History,
  add: Plus,
  open: ExternalLink,
};
export function RowAction({
  action,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  action: keyof typeof rowActionIcons;
}) {
  const Icon = rowActionIcons[action];
  return (
    <button
      type="button"
      {...props}
      className={`${rowActionClass} ${action === "archive" ? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950" : "border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-sky-700 dark:hover:bg-sky-950/50 dark:hover:text-sky-300"} ${props.className || ""}`}
    >
      <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
      {children}
    </button>
  );
}

export function RowActionLink({
  action = "view",
  children,
  className,
  ...props
}: React.ComponentProps<typeof Link> & {
  action?: keyof typeof rowActionIcons;
  className?: string;
}) {
  const Icon = rowActionIcons[action];
  return (
    <Link
      {...props}
      className={`${rowActionClass} border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-sky-700 dark:hover:bg-sky-950/50 dark:hover:text-sky-300 ${className || ""}`}
    >
      <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
      {children}
    </Link>
  );
}

export function Field({
  label,
  children,
  hint,
  error,
  required,
  id: providedId,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
  error?: string;
  required?: boolean;
  id?: string;
}) {
  const generatedId = useId();
  const id = providedId || generatedId;
  const [nativeError, setNativeError] = useState("");
  const message = error || nativeError;
  const control =
    isValidElement(children) &&
    typeof children.type === "string" &&
    ["input", "select", "textarea"].includes(children.type);
  const customLookup = isValidElement(children) && children.type === Lookup;
  const child = children as ReactElement<InputHTMLAttributes<HTMLInputElement>>;
  useEffect(() => {
    if (!control || !nativeError) return;
    const element = document.getElementById(id) as HTMLInputElement | null;
    if (element) setNativeError(element.validationMessage);
  }, [
    control,
    id,
    nativeError,
    child?.props?.value,
    child?.props?.min,
    child?.props?.max,
    child?.props?.step,
    child?.props?.required,
  ]);
  const describedBy =
    [
      child?.props?.["aria-describedby"],
      hint ? `${id}-hint` : "",
      message ? `${id}-error` : "",
    ]
      .filter(Boolean)
      .join(" ") || undefined;
  const props = {
    id,
    "aria-describedby": describedBy,
    "aria-invalid": message ? true : undefined,
    onBlur: (event: React.FocusEvent<HTMLInputElement>) => {
      // Submission handles validation; avoid moving the submit button between
      // pointer-down and click when a new inline error changes the form height.
      if (
        event.relatedTarget instanceof HTMLButtonElement &&
        event.relatedTarget.type === "submit" &&
        event.relatedTarget.form === event.currentTarget.form
      )
        return;
      child.props.onBlur?.(event);
      if (control) setNativeError(event.currentTarget.validationMessage);
    },
    onInvalid: (event: React.FormEvent<HTMLInputElement>) => {
      child.props.onInvalid?.(event);
      if (control) setNativeError(event.currentTarget.validationMessage);
    },
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      child.props.onChange?.(event);
      if (nativeError) setNativeError(event.currentTarget.validationMessage);
    },
  };
  return (
    <div className="grid min-w-0 content-start gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">
      <div className="flex items-baseline gap-1">
        <label htmlFor={control || customLookup || providedId ? id : undefined}>
          {label}
        </label>
        {(required ?? child?.props?.required) && (
          <span className="text-rose-600 dark:text-rose-400" aria-hidden="true">
            *
          </span>
        )}
        {required === false && (
          <span
            aria-hidden="true"
            className="ml-1 text-xs font-normal text-slate-500"
          >
            Optional
          </span>
        )}
      </div>
      {control
        ? cloneElement(child, props)
        : customLookup
          ? cloneElement(
              children as ReactElement<{
                id?: string;
                "aria-describedby"?: string;
                "aria-invalid"?: boolean;
              }>,
              {
                id,
                "aria-describedby": describedBy,
                "aria-invalid": message ? true : undefined,
              },
            )
          : children}
      {hint && (
        <p
          id={`${id}-hint`}
          className="text-xs font-normal leading-5 text-slate-500 dark:text-slate-400"
        >
          {hint}
        </p>
      )}
      {message && (
        <p
          id={`${id}-error`}
          role="alert"
          className="text-xs font-medium text-rose-600 dark:text-rose-400"
        >
          {message}
        </p>
      )}
    </div>
  );
}
export function ErrorMessage({ error }: { error: unknown }) {
  const details =
    axios.isAxiosError(error) && Array.isArray(error.response?.data?.details)
      ? (error.response.data.details as Array<{
          path?: string;
          message: string;
        }>)
      : [];
  return error ? (
    <div
      role="alert"
      className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200"
    >
      {typeof error === "string" ? error : paymentError(error)}
      {!!details.length && (
        <ul className="mt-2 list-inside list-disc">
          {details.map((detail, index) => (
            <li key={index}>
              {detail.path ? `${detail.path}: ` : ""}
              {detail.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  ) : null;
}
export function Badge({ children }: { children: string }) {
  return (
    <span className="inline-block rounded-md bg-sky-50 px-2 py-1 text-xs font-semibold text-sky-800 dark:bg-sky-950 dark:text-sky-200">
      {children.replaceAll("_", " ")}
    </span>
  );
}
export function Pagination({
  page,
  totalPages,
  totalItems,
  onPage,
}: {
  page: number;
  totalPages: number;
  totalItems: number;
  onPage: (value: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 text-sm dark:border-slate-800">
      <span className="text-slate-500">
        {totalItems} results · Page {page} of {Math.max(1, totalPages)}
      </span>
      <div className="flex gap-2">
        <button
          className={secondaryClass}
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
        >
          Previous
        </button>
        <button
          className={secondaryClass}
          disabled={page >= totalPages}
          onClick={() => onPage(page + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
}
export function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      aria-label={title}
      className="w-[min(900px,95vw)] max-h-[90vh] rounded-2xl bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/60 dark:bg-slate-900 dark:text-slate-100"
    >
      <div className="flex items-center justify-between border-b border-slate-200 p-5 dark:border-slate-800">
        <h2 className="text-lg font-bold">{title}</h2>
        <button
          className={secondaryClass}
          onClick={onClose}
          aria-label="Close dialog"
        >
          Close
        </button>
      </div>
      <div className="p-5">{children}</div>
    </dialog>
  );
}

export type Option = {
  id: number;
  name: string;
  sku?: string;
  costPrice?: number | string;
  sellingPrice?: number | string;
  status?: string;
};
export function Lookup({
  path,
  label,
  value,
  onChange,
  initialLabel,
  activeOnly = true,
  required = true,
  id,
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
}: {
  path: string;
  label: string;
  value: number;
  onChange: (id: number, option: Option) => void;
  initialLabel?: string;
  activeOnly?: boolean;
  required?: boolean;
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}) {
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [page, setPage] = useState(1);
  useEffect(() => {
    const timer = setTimeout(() => {
      setTerm(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);
  const query = useQuery({
    queryKey: ["lookup", path, term, page],
    queryFn: async () => {
      const response = await apiClient.get(path, {
        params: { search: term, page, limit: 20 },
      });
      return response.data.data as {
        items: Option[];
        pagination: { hasNextPage: boolean };
      };
    },
  });
  const items = (query.data?.items ?? []).filter(
    (item) => !activeOnly || !item.status || item.status === "ACTIVE",
  );
  return (
    <div className="grid min-w-0 content-start gap-2">
      <input
        aria-label={`Search ${label}`}
        className={inputClass}
        placeholder={`Search ${label.toLowerCase()}…`}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <select
        id={id}
        aria-describedby={describedBy}
        aria-invalid={invalid}
        aria-label={label}
        className={inputClass}
        required={required}
        value={value || ""}
        onChange={(event) => {
          if (event.target.value === "") {
            onChange(0, { id: 0, name: "" });
            return;
          }
          const option = items.find(
            (item) => item.id === Number(event.target.value),
          );
          if (option) onChange(option.id, option);
        }}
      >
        <option value="">
          {query.isLoading ? "Loading…" : `Choose ${label.toLowerCase()}`}
        </option>
        {value > 0 && !items.some((item) => item.id === value) && (
          <option value={value}>{initialLabel || `Selected #${value}`}</option>
        )}
        {items.map((item) => (
          <option key={item.id} value={item.id}>
            {item.sku ? `${item.sku} · ` : ""}
            {item.name}
          </option>
        ))}
      </select>
      <ErrorMessage error={query.error} />
      {(page > 1 || query.data?.pagination.hasNextPage) && (
        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            className={secondaryClass}
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            Earlier
          </button>
          <span>Page {page}</span>
          <button
            type="button"
            className={secondaryClass}
            disabled={!query.data?.pagination.hasNextPage}
            onClick={() => setPage(page + 1)}
          >
            More choices
          </button>
        </div>
      )}
    </div>
  );
}
