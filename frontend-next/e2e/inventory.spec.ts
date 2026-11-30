import { test, expect, Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { io } from "socket.io-client";
const api = process.env.E2E_API_URL || "http://localhost:5100/api/v1";
test.skip(
  process.env.E2E_ALLOW_WRITES !== "true",
  "Run only against an isolated seeded verification database.",
);
async function login(
  page: Page,
  email = "admin@inventory.com",
  password = "Admin@123456",
) {
  await page.goto("/login");
  await page.locator("input[type=email]").fill(email);
  await page.locator("input[type=password]").fill(password);
  await page
    .locator("form")
    .getByRole("button", { name: "Sign In", exact: true })
    .click();
  await expect(page).toHaveURL(/dashboard/);
}
async function mutate(
  page: Page,
  path: string,
  body: unknown = {},
  key = randomUUID(),
) {
  const csrf = await (await page.request.get(`${api}/auth/csrf`)).json();
  return page.request.post(`${api}${path}`, {
    data: body,
    headers: { "X-CSRF-Token": csrf.data.csrfToken, "Idempotency-Key": key },
  });
}
async function first(page: Page, resource: string) {
  return (await (await page.request.get(`${api}/${resource}`)).json()).data
    .items[0];
}
async function fixture(page: Page) {
  const category = await first(page, "categories");
  const supplier = await first(page, "suppliers");
  const customer = await first(page, "customers");
  const warehouse = await first(page, "warehouses");
  const suffix = randomUUID().slice(0, 8);
  const response = await mutate(page, "/products", {
    name: `Verification ${suffix}`,
    sku: `VERIFY-${suffix}`,
    categoryId: category.id,
    costPrice: 10,
    sellingPrice: 15,
    minStockLevel: 5,
    reorderQuantity: 10,
  });
  expect(response.ok(), await response.text()).toBe(true);
  return {
    product: (await response.json()).data,
    warehouse,
    supplier,
    customer,
  };
}
test("purchase creation, approval and partial receiving through the UI", async ({
  page,
}) => {
  await login(page);
  const { product, warehouse, supplier } = await fixture(page);
  await page.goto("/purchase-orders");
  await page.getByRole("button", { name: "Create order", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByRole("combobox", { name: "Supplier", exact: true })
    .selectOption(String(supplier.id));
  await dialog
    .getByRole("combobox", { name: "Warehouse", exact: true })
    .selectOption(String(warehouse.id));
  await dialog
    .getByRole("textbox", { name: "Search Product 1", exact: true })
    .fill(product.sku);
  await expect(
    dialog.getByRole("combobox", { name: "Product 1", exact: true }),
  ).toContainText(product.name);
  await dialog
    .getByRole("combobox", { name: "Product 1", exact: true })
    .selectOption(String(product.id));
  await dialog.getByLabel("Quantity · item 1", { exact: true }).fill("10");
  await dialog.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(page).toHaveURL(/purchase-orders\/\d+/);
  await page
    .getByRole("button", { name: "Submit for approval", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Confirm action" })
    .click();
  await page
    .getByRole("button", { name: "Approve order", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Confirm action" })
    .click();
  await page
    .getByRole("button", { name: "Receive goods", exact: true })
    .click();
  await page.getByRole("dialog").getByRole("spinbutton").fill("4");
  await page.getByRole("button", { name: "Post quantities" }).click();
  await expect(
    page.getByText("PARTIALLY RECEIVED", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Receive goods", exact: true })
    .click();
  await page.getByRole("dialog").getByRole("spinbutton").fill("6");
  await page.getByRole("button", { name: "Post quantities" }).click();
  await expect(page.getByText("RECEIVED", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Goods history" }),
  ).toBeVisible();
  await page
    .locator("main")
    .getByRole("link", { name: /^GRN-/ })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: "Goods receipt", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Print / save PDF" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "← Back to order" }).click();
  await page.screenshot({
    path: "test-results/purchase-complete.png",
    fullPage: true,
  });
});

test("real-time sockets reject anonymous clients and publish committed balances", async ({
  page,
}) => {
  const anonymous = io(api.replace("/api/v1", ""), {
    transports: ["websocket"],
    reconnection: false,
    autoConnect: false,
  });
  try {
    const rejection = new Promise<string>((resolve) =>
      anonymous.once("connect_error", (error) => resolve(error.message)),
    );
    anonymous.connect();
    expect(await rejection).toBe("Authentication required");
  } finally {
    anonymous.disconnect();
  }
  await login(page);
  const { product, warehouse } = await fixture(page);
  const cookies = await page.context().cookies();
  const socket = io(api.replace("/api/v1", ""), {
    transports: ["websocket"],
    reconnection: false,
    autoConnect: false,
    extraHeaders: {
      Cookie: cookies
        .map((cookie) => `${cookie.name}=${cookie.value}`)
        .join("; "),
    },
  });
  try {
    const connection = new Promise<void>((resolve, reject) => {
      socket.once("connect", () => resolve());
      socket.once("connect_error", reject);
    });
    socket.connect();
    await connection;
    const update = new Promise<{ productId: number; quantity: string }>(
      (resolve) =>
        socket.on("stock:updated", (value) => {
          if (value.productId === product.id) resolve(value);
        }),
    );
    const response = await mutate(page, "/inventory/adjust", {
      productId: product.id,
      warehouseId: warehouse.id,
      type: "STOCK_IN",
      quantity: 5,
    });
    expect(response.ok(), await response.text()).toBe(true);
    expect((await update).quantity).toBe("5");
    const rows = (
      await (
        await page.request.get(`${api}/inventory?search=${product.sku}`)
      ).json()
    ).data.items;
    expect(Number(rows[0].quantity)).toBe(5);
  } finally {
    socket.disconnect();
  }
});

test("reservations, partial dispatch, cumulative returns and cancellation keep balances correct", async ({
  page,
}) => {
  await login(page);
  const { product, warehouse, customer } = await fixture(page);
  expect(
    (
      await mutate(page, "/inventory/adjust", {
        productId: product.id,
        warehouseId: warehouse.id,
        type: "STOCK_IN",
        quantity: 20,
      })
    ).ok(),
  ).toBe(true);
  const create = await mutate(page, "/sales-orders", {
    customerId: customer.id,
    warehouseId: warehouse.id,
    items: [{ productId: product.id, quantity: 10, unitPrice: 15 }],
  });
  const order = (await create.json()).data;
  expect((await mutate(page, `/sales-orders/${order.id}/confirm`)).ok()).toBe(
    true,
  );
  expect((await mutate(page, `/sales-orders/${order.id}/reserve`)).ok()).toBe(
    true,
  );
  await page.goto(`/sales-orders/${order.id}`);
  await page
    .getByRole("button", { name: "Dispatch goods", exact: true })
    .click();
  await page.getByRole("dialog").getByRole("spinbutton").fill("4");
  await page.getByRole("button", { name: "Post quantities" }).click();
  await expect(
    page.getByText("PARTIALLY FULFILLED", { exact: true }),
  ).toBeVisible();
  const overReturn = await mutate(page, `/sales-orders/${order.id}/return`, {
    items: [{ productId: product.id, quantity: 5 }],
    reason: "Invalid return",
  });
  expect(overReturn.status()).toBe(422);
  await page.getByRole("button", { name: "Return goods", exact: true }).click();
  await page.getByRole("dialog").getByRole("spinbutton").fill("2");
  await page.getByLabel("Return reason").fill("Damaged packaging");
  await page.getByRole("button", { name: "Post quantities" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(
    (
      await mutate(page, `/sales-orders/${order.id}/fulfill`, {
        items: [{ productId: product.id, quantity: 6 }],
      })
    ).ok(),
  ).toBe(true);
  expect(
    (
      await mutate(page, `/sales-orders/${order.id}/return`, {
        items: [{ productId: product.id, quantity: 9 }],
      })
    ).status(),
  ).toBe(422);
  const balances = (
    await (
      await page.request.get(`${api}/inventory?search=${product.sku}`)
    ).json()
  ).data.items[0];
  expect(Number(balances.quantity)).toBe(12);
  expect(Number(balances.reservedQuantity)).toBe(0);
  const next = (
    await (
      await mutate(page, "/sales-orders", {
        customerId: customer.id,
        warehouseId: warehouse.id,
        items: [{ productId: product.id, quantity: 3, unitPrice: 15 }],
      })
    ).json()
  ).data;
  await mutate(page, `/sales-orders/${next.id}/confirm`);
  await mutate(page, `/sales-orders/${next.id}/reserve`);
  expect((await mutate(page, `/sales-orders/${next.id}/cancel`)).ok()).toBe(
    true,
  );
  const after = (
    await (
      await page.request.get(`${api}/inventory?search=${product.sku}`)
    ).json()
  ).data.items[0];
  expect(Number(after.quantity)).toBe(12);
  expect(Number(after.reservedQuantity)).toBe(0);
});

test("concurrent stock changes, duplicate request keys and failed transfers preserve inventory", async ({
  page,
}) => {
  await login(page);
  const { product, warehouse } = await fixture(page);
  const stock = {
    productId: product.id,
    warehouseId: warehouse.id,
    type: "STOCK_IN",
    quantity: 10,
  };
  const key = randomUUID();
  const repeated = await Promise.all([
    mutate(page, "/inventory/adjust", stock, key),
    mutate(page, "/inventory/adjust", stock, key),
  ]);
  for (const response of repeated)
    expect(response.ok(), await response.text()).toBe(true);
  expect(
    (
      await mutate(page, "/inventory/adjust", { ...stock, quantity: 11 }, key)
    ).status(),
  ).toBe(409);
  const outcomes = await Promise.all([
    mutate(page, "/inventory/adjust", {
      ...stock,
      type: "STOCK_OUT",
      quantity: 7,
    }),
    mutate(page, "/inventory/adjust", {
      ...stock,
      type: "STOCK_OUT",
      quantity: 7,
    }),
  ]);
  expect(outcomes.map((response) => response.status()).sort()).toEqual([
    200, 422,
  ]);
  const invalid = await mutate(page, "/inventory/transfer", {
    productId: product.id,
    fromWarehouseId: warehouse.id,
    toWarehouseId: 2147483647,
    quantity: 1,
  });
  expect(invalid.status()).toBe(422);
  const balances = (
    await (
      await page.request.get(`${api}/inventory?search=${product.sku}`)
    ).json()
  ).data.items[0];
  expect(Number(balances.quantity)).toBe(3);
  const movements = (
    await (
      await page.request.get(
        `${api}/inventory/movements?productId=${product.id}`,
      )
    ).json()
  ).data.items;
  expect(movements).toHaveLength(2);
});

test("CSRF, role restrictions, reports, notifications and mobile navigation", async ({
  page,
}) => {
  await login(page);
  expect(
    (await page.request.post(`${api}/inventory/adjust`, { data: {} })).status(),
  ).toBe(403);
  await page.goto("/reports");
  await page.getByRole("button", { name: "Purchases", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export all matching rows" }).click();
  expect((await download).suggestedFilename()).toBe("purchases.csv");
  await page.goto("/payments");
  await expect(
    page.getByRole("heading", { name: "Payments", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Your sent and received payment requests will appear here."),
  ).toBeVisible();
  await page.goto("/notifications");
  await expect(
    page.getByRole("heading", { name: "Notifications", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Mark all read", exact: true })
    .click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Open navigation" }).click();
  await expect(
    page.getByRole("link", { name: "Products", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Products", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Products", exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/mobile-products.png",
    fullPage: true,
  });
  await page.request.post(`${api}/auth/logout`, {
    headers: {
      "X-CSRF-Token": (
        await (await page.request.get(`${api}/auth/csrf`)).json()
      ).data.csrfToken,
    },
  });
  await page.context().clearCookies();
  await page.setViewportSize({ width: 1280, height: 900 });
  await login(page, "staff@inventory.com", "Staff@123456");
  await page.goto("/inventory");
  await expect(page.getByRole("button", { name: "Adjust stock" })).toHaveCount(
    0,
  );
  await page.goto("/reports");
  await expect(
    page.getByRole("heading", { name: "Access restricted" }),
  ).toBeVisible();
  expect((await page.request.get(`${api}/reports/valuation`)).status()).toBe(
    403,
  );
});
