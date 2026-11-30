"use client";

import { useState, useId } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/providers/auth-provider";
import axios from "axios";
import {
  entityFieldRule,
  validateField,
  FieldRule,
} from "@/lib/form-validation";
import {
  Badge,
  RowAction,
  ErrorMessage,
  Field,
  Lookup,
  Modal,
  Pagination,
  buttonClass,
  inputClass,
  panelClass,
  secondaryClass,
} from "./ui";

type Entity = { id: number; name: string; [key: string]: unknown };
type FormField = FieldRule & {
  key: string;
  path?: string;
  options?: string[];
  default?: string;
  step?: string;
};
const contact: FormField[] = [
  { key: "name", label: "Name", required: true },
  { key: "email", label: "Email", type: "email" },
  { key: "phone", label: "Phone" },
  { key: "city", label: "City" },
  { key: "country", label: "Country" },
];
const config: Record<
  string,
  {
    title: string;
    description: string;
    fields: FormField[];
    columns: string[];
    write: string;
    archive?: string;
  }
> = {
  products: {
    title: "Products",
    description: "Maintain your catalog, pricing and replenishment thresholds.",
    write: "products:write",
    archive: "products:delete",
    columns: ["sku", "name", "brand", "costPrice", "sellingPrice", "status"],
    fields: [
      { key: "name", label: "Product name", required: true },
      { key: "sku", label: "SKU", required: true },
      { key: "barcode", label: "Barcode" },
      {
        key: "categoryId",
        label: "Category",
        type: "lookup",
        path: "/categories",
        required: true,
      },
      { key: "brand", label: "Brand" },
      { key: "unitOfMeasure", label: "Unit of measure", default: "pcs" },
      ...[
        "costPrice",
        "sellingPrice",
        "minStockLevel",
        "maxStockLevel",
        "reorderQuantity",
      ].map((key) => ({
        key,
        label: (
          {
            costPrice: "Cost price",
            sellingPrice: "Selling price",
            minStockLevel: "Minimum stock",
            maxStockLevel: "Maximum stock",
            reorderQuantity: "Reorder quantity",
          } as Record<string, string>
        )[key],
        type: "number" as const,
        default: key === "maxStockLevel" ? "" : "0",
        step: key.includes("Price") ? "0.01" : "0.0001",
        required: key !== "maxStockLevel",
      })),
      {
        key: "status",
        label: "Status",
        type: "select",
        options: ["ACTIVE", "DRAFT"],
        default: "ACTIVE",
      },
      { key: "description", label: "Description", type: "textarea" },
    ],
  },
  categories: {
    title: "Categories",
    description: "Organize the catalog into product families.",
    write: "categories:write",
    archive: "categories:write",
    columns: ["name", "slug", "description"],
    fields: [
      { key: "name", label: "Category name", required: true },
      {
        key: "parentId",
        label: "Parent category (optional)",
        type: "lookup",
        path: "/categories",
      },
      { key: "description", label: "Description", type: "textarea" },
    ],
  },
  warehouses: {
    title: "Warehouses",
    description: "Manage locations while retaining their inventory history.",
    write: "warehouses:write",
    archive: "warehouses:write",
    columns: ["code", "name", "city", "country", "status"],
    fields: [
      { key: "code", label: "Warehouse code", required: true },
      { key: "name", label: "Warehouse name", required: true },
      { key: "address", label: "Address" },
      { key: "city", label: "City" },
      { key: "country", label: "Country" },
    ],
  },
  suppliers: {
    title: "Suppliers",
    description: "Keep procurement contacts and supplier details current.",
    write: "suppliers:write",
    archive: "suppliers:write",
    columns: ["name", "email", "phone", "city"],
    fields: [
      ...contact,
      { key: "address", label: "Address", type: "textarea" },
      { key: "taxId", label: "Tax identifier" },
    ],
  },
  customers: {
    title: "Customers",
    description: "Manage customer contacts, billing and delivery addresses.",
    write: "customers:write",
    archive: "customers:write",
    columns: ["name", "email", "phone", "city"],
    fields: [
      ...contact,
      { key: "billingAddress", label: "Billing address", type: "textarea" },
      { key: "shippingAddress", label: "Shipping address", type: "textarea" },
    ],
  },
};
const label = (value: string) =>
  value
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (letter) => letter.toUpperCase());

export function EntityManager({ resource }: { resource: string }) {
  const base = config[resource];
  const spec = {
    ...base,
    fields: base.fields.map((field) => ({
      ...field,
      ...entityFieldRule(resource, field.key),
    })),
  };
  const cache = useQueryClient();
  const { hasPermission } = useAuth();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [editor, setEditor] = useState<Entity | "new" | null>(null);
  const [view, setView] = useState<Entity | null>(null);
  const [archive, setArchive] = useState<Entity | null>(null);
  const query = useQuery({
    queryKey: [resource, page, search],
    queryFn: async () =>
      (
        await apiClient.get(`/${resource}`, {
          params: { page, search, limit: 15 },
        })
      ).data.data as {
        items: Entity[];
        pagination: { totalPages: number; totalItems: number };
      },
  });
  const remove = useMutation({
    mutationFn: (id: number) => apiClient.delete(`/${resource}/${id}`),
    onSuccess: () => {
      cache.invalidateQueries();
      setArchive(null);
    },
  });
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-sky-600">
            Master data
          </p>
          <h1 className="mt-1 text-2xl font-bold">{spec.title}</h1>
          <p className="mt-1 text-sm text-slate-500">{spec.description}</p>
        </div>
        {hasPermission(spec.write) && (
          <button className={buttonClass} onClick={() => setEditor("new")}>
            Add {resource === "categories" ? "category" : resource.slice(0, -1)}
          </button>
        )}
      </div>
      <div className={panelClass}>
        <input
          className={`${inputClass} mb-5 max-w-lg`}
          aria-label={`Search ${resource}`}
          placeholder={`Search ${resource}…`}
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
        />
        <ErrorMessage error={query.error} />
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-500">
              <tr>
                {spec.columns.map((column) => (
                  <th className="p-3" key={column}>
                    {label(column)}
                  </th>
                ))}
                <th className="p-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {query.data?.items.map((row) => (
                <tr
                  key={row.id}
                  className="border-t border-slate-100 dark:border-slate-800"
                >
                  {spec.columns.map((column) => (
                    <td key={column} className="max-w-xs p-3">
                      {column === "status" ? (
                        <Badge>{String(row[column])}</Badge>
                      ) : (
                        String(row[column] ?? "—")
                      )}
                    </td>
                  ))}
                  <td className="p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <RowAction
                        action="view"
                        aria-label={`Details for ${row.name}`}
                        onClick={() => setView(row)}
                      >
                        Details
                      </RowAction>
                      {hasPermission(spec.write) && (
                        <RowAction
                          action="edit"
                          aria-label={`Edit ${row.name}`}
                          onClick={() => setEditor(row)}
                        >
                          Edit
                        </RowAction>
                      )}
                      {spec.archive && hasPermission(spec.archive) && (
                        <RowAction
                          action="archive"
                          aria-label={`Archive ${row.name}`}
                          onClick={() => {
                            remove.reset();
                            setArchive(row);
                          }}
                        >
                          Archive
                        </RowAction>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {query.isLoading && (
          <p role="status" className="p-8 text-center text-slate-500">
            Loading {resource}…
          </p>
        )}
        {!query.isLoading && !query.error && !query.data?.items.length && (
          <p className="p-8 text-center text-slate-500">
            No records match your search.
          </p>
        )}
        {query.data && (
          <Pagination page={page} {...query.data.pagination} onPage={setPage} />
        )}
      </div>
      {editor && (
        <Modal
          title={
            editor === "new"
              ? `Add ${spec.title.toLowerCase()}`
              : `Edit ${editor.name}`
          }
          onClose={() => setEditor(null)}
        >
          <EntityForm
            resource={resource}
            fields={spec.fields}
            entity={editor === "new" ? undefined : editor}
            onClose={() => setEditor(null)}
          />
        </Modal>
      )}
      {view && (
        <Modal title={view.name} onClose={() => setView(null)}>
          <dl className="grid gap-4 sm:grid-cols-2">
            {spec.fields
              .filter((field) => field.type !== "lookup")
              .map((field) => (
                <div key={field.key}>
                  <dt className="text-xs uppercase text-slate-500">
                    {field.label}
                  </dt>
                  <dd className="mt-1 whitespace-pre-wrap text-sm">
                    {String(view[field.key] ?? "—")}
                  </dd>
                </div>
              ))}
          </dl>
        </Modal>
      )}
      {archive && (
        <Modal
          title={`Archive ${archive.name}`}
          onClose={() => setArchive(null)}
        >
          <p className="text-sm text-slate-500">
            This removes the record from active lists. Historical orders and
            movements remain available. Records with stock or open orders must
            be resolved first.
          </p>
          <ErrorMessage error={remove.error} />
          <div className="mt-5 flex justify-end gap-2">
            <button className={secondaryClass} onClick={() => setArchive(null)}>
              Back
            </button>
            <button
              className={buttonClass}
              disabled={remove.isPending}
              onClick={() => remove.mutate(archive.id)}
            >
              {remove.isPending ? "Archiving…" : "Archive record"}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function EntityForm({
  resource,
  fields,
  entity,
  onClose,
}: {
  resource: string;
  fields: FormField[];
  entity?: Entity;
  onClose: () => void;
}) {
  const cache = useQueryClient();
  const prefix = useId();
  const [draft, setDraft] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      fields.map((field) => [
        field.key,
        String(entity?.[field.key] ?? field.default ?? ""),
      ]),
    ),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);
  function validate(values: Record<string, string>) {
    const next: Record<string, string> = {};
    for (const field of fields) {
      const message = validateField(values[field.key] || "", field);
      if (message) next[field.key] = message;
    }
    if (
      resource === "products" &&
      values.maxStockLevel &&
      Number(values.maxStockLevel) < Number(values.minStockLevel || 0)
    )
      next.maxStockLevel = "Maximum stock must be at least the minimum stock.";
    return next;
  }
  function change(key: string, value: string) {
    const next = { ...draft, [key]: value };
    setDraft(next);
    if (submitted || errors[key]) setErrors(validate(next));
    if (save.isError) save.reset();
  }
  const save = useMutation({
    mutationFn: () => {
      const body: Record<string, string | number | null> = {};
      for (const field of fields) {
        const value = draft[field.key].trim();
        if (!value) {
          if (entity && !field.required && field.key !== "status")
            body[field.key] = null;
          continue;
        }
        body[field.key] = ["number", "lookup"].includes(field.type || "")
          ? Number(value)
          : value;
      }
      return entity
        ? apiClient.patch(`/${resource}/${entity.id}`, body)
        : apiClient.post(`/${resource}`, body);
    },
    onSuccess: () => {
      cache.invalidateQueries();
      onClose();
    },
    onError: (error) => {
      if (
        axios.isAxiosError(error) &&
        Array.isArray(error.response?.data?.details)
      ) {
        const mapped: Record<string, string> = {};
        for (const issue of error.response.data.details)
          if (
            typeof issue.path === "string" &&
            fields.some((field) => field.key === issue.path)
          )
            mapped[issue.path] = issue.message;
        setErrors((current) => ({ ...current, ...mapped }));
      }
    },
  });
  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        setSubmitted(true);
        const next = validate(draft);
        setErrors(next);
        const first = fields.find((field) => next[field.key]);
        if (first) {
          document.getElementById(`${prefix}-${first.key}`)?.focus();
          return;
        }
        save.mutate();
      }}
    >
      <p className="text-xs text-slate-500 dark:text-slate-400">
        Fields marked <span className="text-rose-600">*</span> are required.
        Optional fields can be left empty.
      </p>
      {submitted && Object.keys(errors).length > 0 && (
        <p
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
        >
          Please correct the highlighted fields before saving.
        </p>
      )}
      <div className="grid items-start gap-5 sm:grid-cols-2">
        {fields.map((field) => {
          const id = `${prefix}-${field.key}`;
          const onBlur = () => {
            const message = validate(draft)[field.key];
            setErrors((current) => {
              const next = { ...current };
              if (message) next[field.key] = message;
              else delete next[field.key];
              return next;
            });
          };
          return (
            <div
              key={field.key}
              className={field.type === "textarea" ? "sm:col-span-2" : ""}
            >
              <Field
                id={id}
                label={field.label}
                required={Boolean(field.required)}
                hint={field.hint}
                error={errors[field.key]}
              >
                {field.type === "lookup" ? (
                  <Lookup
                    path={field.path!}
                    label={field.label}
                    value={Number(draft[field.key])}
                    required={Boolean(field.required)}
                    initialLabel={String(
                      (
                        entity?.[
                          field.key === "categoryId" ? "category" : "parent"
                        ] as { name?: string } | undefined
                      )?.name || "",
                    )}
                    onChange={(value) =>
                      change(field.key, value ? String(value) : "")
                    }
                  />
                ) : field.type === "textarea" ? (
                  <textarea
                    className={inputClass}
                    maxLength={field.maxLength}
                    rows={3}
                    placeholder={field.placeholder}
                    value={draft[field.key]}
                    onBlur={onBlur}
                    onChange={(event) => change(field.key, event.target.value)}
                  />
                ) : field.type === "select" ? (
                  <select
                    className={inputClass}
                    value={draft[field.key]}
                    onBlur={onBlur}
                    onChange={(event) => change(field.key, event.target.value)}
                  >
                    {field.options?.map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    className={inputClass}
                    type={field.type || "text"}
                    inputMode={
                      field.type === "number"
                        ? "decimal"
                        : field.type === "tel"
                          ? "tel"
                          : undefined
                    }
                    required={field.required}
                    minLength={field.minLength}
                    maxLength={field.maxLength}
                    min={field.min}
                    max={field.max}
                    step={field.step}
                    autoComplete={field.autoComplete}
                    placeholder={field.placeholder}
                    value={draft[field.key]}
                    onBlur={onBlur}
                    onChange={(event) => change(field.key, event.target.value)}
                  />
                )}
              </Field>
            </div>
          );
        })}
      </div>
      <ErrorMessage error={save.error} />
      <div className="flex justify-end gap-2">
        <button className={secondaryClass} type="button" onClick={onClose}>
          Cancel
        </button>
        <button className={buttonClass} disabled={save.isPending}>
          {save.isPending ? "Saving?" : "Save changes"}
        </button>
      </div>
    </form>
  );
}
