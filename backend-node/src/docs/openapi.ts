const id = {
  name: "id",
  in: "path",
  required: true,
  schema: { type: "integer", minimum: 1 },
};
const csrf = {
  type: "apiKey",
  in: "header",
  name: "X-CSRF-Token",
  description:
    "Obtain the token from GET /auth/csrf using the same cookie session.",
};
const requestKey = {
  name: "Idempotency-Key",
  in: "header",
  required: true,
  schema: { type: "string", format: "uuid" },
  description: "Preserve the key when retrying the same operation.",
};
const pagination = [
  {
    name: "page",
    in: "query",
    schema: { type: "integer", default: 1, minimum: 1 },
  },
  {
    name: "limit",
    in: "query",
    schema: { type: "integer", default: 20, maximum: 100 },
  },
  { name: "search", in: "query", schema: { type: "string" } },
];
const responses = {
  200: {
    description:
      "Successful response. Paginated results use data.items and data.pagination.",
  },
  400: { description: "Invalid input or missing request key" },
  401: { description: "Session required" },
  403: { description: "Permission, origin or CSRF check failed" },
  409: { description: "Conflict or reused request key with changed data" },
  422: { description: "Business rule rejected the operation" },
};
const body = (schema: unknown) => ({
  required: true,
  content: { "application/json": { schema } },
});
const quantityItems = {
  type: "object",
  required: ["items"],
  properties: {
    notes: { type: "string", maxLength: 500 },
    reason: { type: "string", maxLength: 500 },
    items: {
      type: "array",
      minItems: 1,
      items: {
        type: "object",
        required: ["productId", "quantity"],
        properties: {
          productId: { type: "integer" },
          quantity: { type: "number", minimum: 0.0001 },
        },
      },
    },
  },
};
const order = (partner: string) => ({
  type: "object",
  required: [partner, "warehouseId", "items"],
  properties: {
    [partner]: { type: "integer" },
    warehouseId: { type: "integer" },
    notes: { type: "string", maxLength: 500 },
    items: {
      type: "array",
      minItems: 1,
      maxItems: 100,
      items: {
        type: "object",
        required: ["productId", "quantity", "unitPrice"],
        properties: {
          productId: { type: "integer" },
          quantity: { type: "number", minimum: 0.0001 },
          unitPrice: { type: "number", minimum: 0 },
          taxRate: { type: "number", minimum: 0, maximum: 100 },
          discountAmount: { type: "number", minimum: 0 },
        },
      },
    },
  },
});
const secured = [{ cookieAuth: [], csrf: [] }];
const paths: Record<string, unknown> = {
  "/health": {
    get: { summary: "Service and database health", security: [], responses },
  },
  "/health/ready": {
    get: {
      summary: "Database readiness (503 when unavailable)",
      security: [],
      responses,
    },
  },
  "/auth/options": {
    get: {
      summary: "Available registration and recovery flows",
      security: [],
      responses,
    },
  },
  "/auth/csrf": {
    get: {
      summary: "Obtain CSRF token for this cookie session",
      security: [],
      responses,
    },
  },
  "/auth/login": {
    post: {
      summary: "Start a cookie session",
      security: [],
      requestBody: body({
        type: "object",
        required: ["email", "password"],
        properties: {
          email: { type: "string", format: "email" },
          password: { type: "string" },
        },
      }),
      responses,
    },
  },
  "/auth/register": {
    post: {
      summary: "Register a Viewer when public registration is enabled",
      security: [],
      requestBody: body({
        type: "object",
        required: ["name", "email", "password"],
        properties: {
          name: { type: "string" },
          email: { type: "string", format: "email" },
          password: { type: "string", minLength: 8 },
        },
      }),
      responses,
    },
  },
  "/auth/refresh": {
    post: {
      summary: "Rotate the HttpOnly refresh cookie",
      security: [],
      responses,
    },
  },
  "/auth/logout": {
    post: {
      summary: "Revoke refresh session and clear cookies",
      security: secured,
      responses,
    },
  },
  "/auth/me": { get: { summary: "Current user and permissions", responses } },
  "/users/me": {
    get: { summary: "Profile", responses },
    patch: { summary: "Edit own name/avatar", security: secured, responses },
  },
  "/users": {
    get: {
      summary: "List workspace users (users:read)",
      parameters: pagination,
      responses,
    },
  },
  "/users/roles": {
    get: {
      summary: "List assignable roles for administrators (users:write)",
      responses,
    },
  },
  "/users/{id}/role": {
    patch: {
      summary: "Change another user's role (administrator, users:write)",
      parameters: [id],
      security: secured,
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["roleId"],
              properties: { roleId: { type: "integer", minimum: 1 } },
            },
          },
        },
      },
      responses,
    },
  },
  "/notifications": {
    get: {
      summary: "Current user notifications",
      parameters: pagination,
      responses,
    },
  },
  "/notifications/read-all": {
    patch: {
      summary: "Mark own notifications read",
      security: secured,
      responses,
    },
  },
  "/notifications/{id}/read": {
    patch: {
      summary: "Mark one own notification read",
      parameters: [id],
      security: secured,
      responses,
    },
  },
  "/inventory": {
    get: {
      summary: "Stock balances",
      parameters: [
        ...pagination,
        { name: "warehouseId", in: "query", schema: { type: "integer" } },
        { name: "lowStock", in: "query", schema: { type: "boolean" } },
      ],
      responses,
    },
  },
  "/inventory/movements": {
    get: {
      summary: "Immutable movement ledger",
      parameters: [
        ...pagination,
        { name: "productId", in: "query", schema: { type: "integer" } },
      ],
      responses,
    },
  },
  "/inventory/adjust": {
    post: {
      summary: "Stock in/out or counted physical balance",
      security: secured,
      parameters: [requestKey],
      requestBody: body({
        type: "object",
        required: ["productId", "warehouseId", "type", "quantity"],
        properties: {
          productId: { type: "integer" },
          warehouseId: { type: "integer" },
          type: {
            type: "string",
            enum: ["STOCK_IN", "STOCK_OUT", "ADJUSTMENT", "RECONCILIATION"],
          },
          quantity: { type: "number", minimum: 0 },
          notes: { type: "string", maxLength: 500 },
        },
      }),
      responses,
    },
  },
  "/inventory/transfer": {
    post: {
      summary: "Atomic warehouse transfer",
      security: secured,
      parameters: [requestKey],
      requestBody: body({
        type: "object",
        required: ["productId", "fromWarehouseId", "toWarehouseId", "quantity"],
        properties: {
          productId: { type: "integer" },
          fromWarehouseId: { type: "integer" },
          toWarehouseId: { type: "integer" },
          quantity: { type: "number", minimum: 0.0001 },
          notes: { type: "string", maxLength: 500 },
        },
      }),
      responses,
    },
  },
};
for (const resource of [
  "products",
  "categories",
  "warehouses",
  "suppliers",
  "customers",
]) {
  paths[`/${resource}`] = {
    get: { summary: `List ${resource}`, parameters: pagination, responses },
    post: { summary: `Create ${resource}`, security: secured, responses },
  };
  paths[`/${resource}/{id}`] = {
    ...(resource !== "categories"
      ? { get: { summary: "Record details", parameters: [id], responses } }
      : {}),
    patch: {
      summary: "Edit record",
      parameters: [id],
      security: secured,
      responses,
    },
    delete: {
      summary: "Guarded soft archival",
      parameters: [id],
      security: secured,
      responses,
    },
  };
}
for (const kind of ["purchase", "sales"]) {
  const path = `/${kind}-orders`;
  paths[path] = {
    get: { summary: "Search orders", parameters: pagination, responses },
    post: {
      summary: "Create draft order",
      security: secured,
      parameters: [requestKey],
      requestBody: body(
        order(kind === "purchase" ? "supplierId" : "customerId"),
      ),
      responses,
    },
  };
  paths[`${path}/{id}`] = {
    get: {
      summary: "Order, goods history and activity",
      parameters: [id],
      responses,
    },
    patch: {
      summary: "Replace draft contents",
      security: secured,
      parameters: [id, requestKey],
      requestBody: body(
        order(kind === "purchase" ? "supplierId" : "customerId"),
      ),
      responses,
    },
  };
  for (const action of kind === "purchase"
    ? ["submit", "approve", "cancel", "receive"]
    : ["confirm", "reserve", "cancel", "fulfill", "return"]) {
    paths[`${path}/{id}/${action}`] = {
      post: {
        summary: `${action} order`,
        parameters: [id, requestKey],
        security: secured,
        ...(["receive", "fulfill", "return"].includes(action)
          ? { requestBody: body(quantityItems) }
          : {}),
        responses,
      },
    };
  }
}
for (const name of ["overview", "analytics", "recent-activities"])
  paths[`/dashboard/${name}`] = {
    get: { summary: `Dashboard ${name}`, responses },
  };
for (const name of [
  "valuation",
  "low-stock",
  "movements",
  "purchases",
  "sales",
])
  paths[`/reports/${name}`] = {
    get: {
      summary: `${name} report; CSV requires reports:export`,
      parameters: [
        ...pagination,
        { name: "warehouseId", in: "query", schema: { type: "integer" } },
        {
          name: "startDate",
          in: "query",
          schema: { type: "string", format: "date" },
        },
        {
          name: "endDate",
          in: "query",
          schema: { type: "string", format: "date" },
          description: "Inclusive UTC calendar date",
        },
        {
          name: "format",
          in: "query",
          schema: { type: "string", enum: ["json", "csv"] },
        },
      ],
      responses,
    },
  };
for (const name of ["", "/people", "/connect", "/{id}"])
  paths[`/payments${name}`] = {
    get: {
      summary: `Participant-only payment ${name || "history"}`,
      responses,
    },
  };
for (const name of ["", "/checkout", "/connect/onboarding"])
  paths[`/payments${name}`] = {
    ...((paths[`/payments${name}`] as object) || {}),
    post: {
      summary: `Payment ${name || "request"}`,
      security: secured,
      responses,
    },
  };
export const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "FlowStock API",
    version: "1.1.0",
    description:
      "Single-organization inventory and order workflows. Authenticate first, get /auth/csrf, and use a unique Idempotency-Key for each inventory/order operation. Paginated responses use data.items and data.pagination. Payment configuration is documented in backend-node/README.md.",
  },
  servers: [{ url: "/api/v1", description: "Current API host" }],
  components: {
    securitySchemes: {
      cookieAuth: { type: "apiKey", in: "cookie", name: "access_token" },
      csrf,
    },
  },
  security: [{ cookieAuth: [] }],
  paths,
};
