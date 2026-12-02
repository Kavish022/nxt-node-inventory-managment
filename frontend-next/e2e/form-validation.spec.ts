import { test, expect, Page } from "@playwright/test";

async function mockApplication(page: Page) {
  const supplier: Record<string, unknown> = {
    id: 11,
    name: "Acme Supplies",
    email: "sales@example.com",
    phone: "9876543210",
    city: "Mumbai",
    country: "India",
  };
  const writes: Array<{
    method: string;
    path: string;
    body: Record<string, unknown>;
  }> = [];
  const suppliers = [supplier];
  const pagination = {
    page: 1,
    limit: 20,
    totalItems: 1,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false,
  };
  await page.routeWebSocket(/\/socket\.io\//, (socket) => {
    socket.send(
      "0" +
        JSON.stringify({
          sid: "form-verification",
          upgrades: [],
          pingInterval: 25000,
          pingTimeout: 20000,
        }),
    );
    socket.onMessage((message) => {
      if (message === "40")
        socket.send("40" + JSON.stringify({ sid: "form-verification" }));
    });
  });
  await page.route(/\/api\/v1\//, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    let data: unknown = {};
    if (request.method() !== "GET") {
      const body = request.postDataJSON();
      writes.push({ method: request.method(), path, body });
      if (path.endsWith("/suppliers")) {
        const created = { id: 12, ...body };
        suppliers.push(created as typeof supplier);
        data = created;
      } else if (path.endsWith("/suppliers/11")) {
        Object.assign(supplier, body);
        data = supplier;
      }
    } else if (path.endsWith("/auth/me"))
      data = {
        id: 9003,
        name: "Form verification",
        role: "SUPER_ADMIN",
        permissions: [],
        email: "forms@example.invalid",
      };
    else if (path.endsWith("/auth/csrf"))
      data = { csrfToken: "form-verification-token" };
    else if (path.endsWith("/suppliers"))
      data = { items: suppliers, pagination };
    else if (path.endsWith("/categories"))
      data = { items: [{ id: 13, name: "Electrical parts" }], pagination };
    else if (path.endsWith("/warehouses"))
      data = {
        items: [{ id: 14, name: "West depot", status: "ACTIVE" }],
        pagination,
      };
    else if (path.endsWith("/products"))
      data = {
        items: path.includes("inventory")
          ? []
          : [{ id: 15, name: "Motor", sku: "MOTOR-001", status: "ACTIVE" }],
        pagination,
      };
    else if (path.endsWith("/notifications"))
      data = { items: [], pagination: { ...pagination, totalItems: 0 } };
    else data = { items: [], pagination };
    await route.fulfill({ json: { success: true, data } });
  });
  return { writes };
}

test("styled row actions and accessible contact validation block malformed submissions", async ({
  page,
}) => {
  const { writes } = await mockApplication(page);
  await page.goto("/suppliers");
  const edit = page.getByRole("button", {
    name: "Edit Acme Supplies",
    exact: true,
  });
  await expect(edit).toBeVisible();
  for (const name of [
    "Details for Acme Supplies",
    "Edit Acme Supplies",
    "Archive Acme Supplies",
  ]) {
    const action = page.getByRole("button", { name, exact: true });
    expect(await action.locator("svg").count()).toBe(1);
    expect((await action.boundingBox())!.height).toBeGreaterThanOrEqual(36);
    expect(
      await action.evaluate(
        (element) => getComputedStyle(element).borderTopWidth,
      ),
    ).toBe("1px");
  }
  await page.getByRole("button", { name: "Add supplier", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Phone", { exact: true })).toHaveAttribute(
    "type",
    "tel",
  );
  await expect(dialog.getByLabel("Email", { exact: true })).toHaveAttribute(
    "type",
    "email",
  );
  await expect(dialog.getByLabel("Name", { exact: true })).toHaveAttribute(
    "maxlength",
    "180",
  );
  await dialog
    .getByRole("button", { name: "Save changes", exact: true })
    .click();
  await expect(dialog.getByLabel("Name", { exact: true })).toBeFocused();
  await expect(dialog.getByLabel("Name", { exact: true })).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await dialog.getByLabel("Name", { exact: true }).fill("New supplier");
  await dialog.getByLabel("Email", { exact: true }).fill("broken-email");
  await dialog.getByLabel("Phone", { exact: true }).fill("phoneABC");
  await dialog
    .getByRole("button", { name: "Save changes", exact: true })
    .click();
  await expect(dialog.getByLabel("Email", { exact: true })).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await expect(dialog.getByLabel("Phone", { exact: true })).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  expect(writes).toHaveLength(0);
  await dialog.getByLabel("Email", { exact: true }).fill("new@example.com");
  await dialog.getByLabel("Phone", { exact: true }).fill("+91 98765 43210");
  await dialog
    .getByRole("button", { name: "Save changes", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(writes[0].body).toMatchObject({
    name: "New supplier",
    phone: "+91 98765 43210",
    email: "new@example.com",
  });
  await edit.click();
  await page.getByRole("dialog").getByLabel("Phone", { exact: true }).fill("");
  await page.getByRole("dialog").getByLabel("Email", { exact: true }).fill("");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Save changes", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(writes.at(-1)?.body).toMatchObject({ phone: null, email: null });
  await page.getByRole("button", { name: "Toggle color theme" }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await edit.scrollIntoViewIfNeeded();
  await expect(edit).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
  ).toBe(false);
});

test("product forms enforce selection, code format, money precision and stock thresholds", async ({
  page,
}) => {
  const { writes } = await mockApplication(page);
  await page.goto("/products");
  await page.getByRole("button", { name: "Add product", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Product name", { exact: true }).fill("Motor");
  await dialog.getByLabel("SKU", { exact: true }).fill("BAD SKU!");
  await dialog.getByLabel("Cost price", { exact: true }).fill("10.123");
  await dialog.getByLabel("Minimum stock", { exact: true }).fill("10");
  await dialog.getByLabel("Maximum stock", { exact: true }).fill("5");
  await dialog
    .getByRole("button", { name: "Save changes", exact: true })
    .click();
  for (const label of ["SKU", "Category", "Cost price", "Maximum stock"])
    await expect(dialog.getByLabel(label, { exact: true })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  expect(writes).toHaveLength(0);
  await dialog.getByLabel("SKU", { exact: true }).fill("MOTOR-001/A");
  await dialog
    .getByRole("combobox", { name: "Category", exact: true })
    .selectOption("13");
  await dialog.getByLabel("Cost price", { exact: true }).fill("10.12");
  await dialog.getByLabel("Maximum stock", { exact: true }).fill("20");
  await dialog
    .getByRole("button", { name: "Save changes", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(writes[0].body).toMatchObject({
    sku: "MOTOR-001/A",
    categoryId: 13,
    costPrice: 10.12,
    minStockLevel: 10,
    maxStockLevel: 20,
  });
});

test("stock forms explain constraints and reject invalid quantities before posting", async ({
  page,
}) => {
  const { writes } = await mockApplication(page);
  await page.goto("/inventory");
  await page.getByRole("button", { name: "Adjust stock", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByRole("combobox", { name: "Product", exact: true })
    .selectOption("15");
  await dialog
    .getByRole("combobox", { name: "Source warehouse", exact: true })
    .selectOption("14");
  const quantity = dialog.getByRole("spinbutton");
  await quantity.fill("-1");
  await dialog
    .getByLabel("Reason", { exact: true })
    .fill("Inventory correction");
  await dialog
    .getByRole("button", { name: "Post stock operation", exact: true })
    .click();
  await expect(quantity).toHaveAttribute("aria-invalid", "true");
  expect(writes).toHaveLength(0);
  await quantity.fill("2");
  await dialog.getByLabel("Reason", { exact: true }).fill("   ");
  await dialog
    .getByRole("button", { name: "Post stock operation", exact: true })
    .click();
  expect(writes).toHaveLength(0);
  await dialog
    .getByLabel("Reason", { exact: true })
    .fill("Physical inventory correction");
  await dialog
    .getByRole("button", { name: "Post stock operation", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(writes[0].body).toMatchObject({
    quantity: 2,
    notes: "Physical inventory correction",
  });
});
