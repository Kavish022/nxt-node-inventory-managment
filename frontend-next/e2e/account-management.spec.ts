import { expect, Page, test } from "@playwright/test";

async function mockAccount(page: Page, role = "VIEWER") {
  const roles = [
    {
      id: 1,
      name: "SUPER_ADMIN",
      description: "Full workspace administration",
    },
    { id: 2, name: "ADMIN", description: "Manage users and operations" },
    { id: 5, name: "STAFF", description: "Daily inventory tasks" },
    { id: 6, name: "VIEWER", description: "Read-only access" },
  ];
  const admin = role === "SUPER_ADMIN" || role === "ADMIN";
  const user = {
    id: admin ? 1 : 2,
    name: admin ? "Alex Admin" : "Taylor Viewer",
    email: admin ? "admin@example.test" : "viewer@example.test",
    role,
    permissions: admin
      ? ["dashboard:read", "users:read", "users:write"]
      : ["dashboard:read"],
    avatarUrl: null as string | null,
    accountStatus: "ACTIVE",
    createdAt: "2026-12-01T00:00:00Z",
  };
  const accounts = [
    {
      ...user,
      id: 1,
      name: "Alex Admin",
      email: "admin@example.test",
      roleId: admin ? (role === "ADMIN" ? 2 : 1) : 1,
      role: roles.find((item) => item.name === (admin ? role : "SUPER_ADMIN")),
      lastLoginAt: null,
    },
    {
      ...user,
      id: 2,
      name: "Taylor Viewer",
      email: "viewer@example.test",
      roleId: 6,
      role: roles[3],
      lastLoginAt: null,
    },
    {
      ...user,
      id: 9,
      name: "Root User",
      email: "root@example.test",
      roleId: 1,
      role: roles[0],
      lastLoginAt: null,
    },
  ];
  let signedIn = true;
  const writes: Array<{ path: string; body: Record<string, unknown> }> = [];
  await page.routeWebSocket(/\/socket\.io\//, (socket) => {
    socket.send(
      "0" +
        JSON.stringify({
          sid: "account-test",
          upgrades: [],
          pingInterval: 25000,
          pingTimeout: 20000,
        }),
    );
    socket.onMessage((message) => {
      if (message === "40")
        socket.send("40" + JSON.stringify({ sid: "account-test" }));
    });
  });
  await page.route("https://images.example.test/avatar.svg", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><rect width="48" height="48" fill="#0284c7"/></svg>',
    }),
  );
  await page.route(/\/api\/v1\//, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    let data: unknown = {};
    let status = 200;
    if (request.method() !== "GET") {
      const body = request.postDataJSON() || {};
      writes.push({ path, body });
      if (path.endsWith("/users/me")) {
        Object.assign(user, body);
        data = user;
      } else if (/\/users\/\d+\/role$/.test(path)) {
        const account = accounts.find(
          (item) => item.id === Number(path.split("/").at(-2)),
        )!;
        account.roleId = Number(body.roleId);
        account.role = roles.find((item) => item.id === account.roleId);
        data = account;
      } else if (
        path.endsWith("/auth/change-password") ||
        path.endsWith("/auth/logout")
      )
        signedIn = false;
      else if (path.endsWith("/auth/refresh")) status = 401;
    } else if (path.endsWith("/auth/me")) {
      data = user;
      status = signedIn ? 200 : 401;
    } else if (path.endsWith("/auth/csrf"))
      data = { csrfToken: "account-test" };
    else if (path.endsWith("/auth/options"))
      data = { registrationEnabled: true, passwordRecoveryEnabled: false };
    else if (path.endsWith("/users/roles"))
      data =
        role === "SUPER_ADMIN"
          ? roles
          : roles.filter((item) => item.name !== "SUPER_ADMIN");
    else if (path.endsWith("/users")) {
      const search = url.searchParams.get("search")?.toLowerCase() || "";
      const items = accounts.filter((item) =>
        (item.name + item.email).toLowerCase().includes(search),
      );
      data = {
        items,
        pagination: {
          page: 1,
          limit: 10,
          totalItems: items.length,
          totalPages: 1,
        },
      };
    }
    await route.fulfill({ status, json: { success: status < 400, data } });
  });
  return { user, writes };
}

test("profile avatar, mobile account menu and independent password visibility controls", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { writes } = await mockAccount(page);
  await page.goto("/settings");
  await expect(
    page.getByRole("heading", { name: "Account & profile" }),
  ).toBeVisible();
  await expect(
    page.getByText(
      /Read-only access to products, inventory metrics and reports/,
    ),
  ).toBeVisible();
  const trigger = page.getByRole("button", { name: "Open account menu" });
  await trigger.click();
  const menu = page.getByRole("navigation", { name: "Account menu" });
  await expect(menu.getByText("viewer@example.test")).toBeVisible();
  await expect(menu.getByRole("link", { name: "Users & roles" })).toHaveCount(
    0,
  );
  await page.keyboard.press("Escape");
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  const profile = page.getByRole("form", { name: "Edit profile" });
  await profile.getByLabel("Full name", { exact: true }).fill("Taylor Updated");
  await profile
    .getByLabel("Avatar image URL", { exact: true })
    .fill("javascript:alert(1)");
  await profile.getByRole("button", { name: "Save profile" }).click();
  await expect(
    profile.getByText(
      "Use an HTTP or HTTPS image URL of at most 500 characters.",
    ),
  ).toBeVisible();
  expect(
    writes.filter((write) => write.path.endsWith("/users/me")),
  ).toHaveLength(0);
  await profile
    .getByLabel("Avatar image URL", { exact: true })
    .fill("https://images.example.test/avatar.svg");
  await profile.getByRole("button", { name: "Save profile" }).click();
  await expect(profile.getByText("Profile saved.")).toBeVisible();
  await expect(
    page
      .locator("header")
      .getByRole("img", { name: "Avatar for Taylor Updated" })
      .locator("img"),
  ).toHaveAttribute("src", "https://images.example.test/avatar.svg");
  await profile.getByRole("button", { name: "Use initials instead" }).click();
  await profile.getByRole("button", { name: "Save profile" }).click();
  await expect(profile.getByText("Profile saved.")).toBeVisible();
  expect(
    writes.filter((write) => write.path.endsWith("/users/me")).at(-1)?.body
      .avatarUrl,
  ).toBeNull();
  await expect(
    page
      .locator("header")
      .getByRole("img", { name: "Avatar for Taylor Updated" }),
  ).toHaveText("TU");
  const password = page.getByRole("form", {
    name: "Change password",
    exact: true,
  });
  await password
    .getByLabel("Current password", { exact: true })
    .fill("Current@12345");
  await password
    .getByLabel("New password", { exact: true })
    .fill("New@12345678");
  await password
    .getByLabel("Confirm new password", { exact: true })
    .fill("different");
  for (const label of [
    "Current password",
    "New password",
    "Confirm new password",
  ]) {
    const input = password.getByLabel(label, { exact: true });
    await expect(input).toHaveAttribute("type", "password");
    await password
      .getByRole("button", { name: `Show ${label.toLowerCase()}`, exact: true })
      .click();
    await expect(input).toHaveAttribute("type", "text");
    await password
      .getByRole("button", { name: `Hide ${label.toLowerCase()}`, exact: true })
      .click();
    await expect(input).toHaveAttribute("type", "password");
  }
  await password
    .getByRole("button", { name: "Change password", exact: true })
    .click();
  await expect(password.getByText("Passwords do not match.")).toBeVisible();
  expect(
    writes.filter((write) => write.path.endsWith("/auth/change-password")),
  ).toHaveLength(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await password
    .getByLabel("Confirm new password", { exact: true })
    .fill("New@12345678");
  await password
    .getByRole("button", { name: "Change password", exact: true })
    .click();
  await expect(page).toHaveURL(/\/login$/);
  expect(
    writes.find((write) => write.path.endsWith("/auth/change-password"))?.body,
  ).toEqual({ currentPassword: "Current@12345", newPassword: "New@12345678" });
});

test("Super Admin can search users and change another user's role", async ({
  page,
}) => {
  const { writes } = await mockAccount(page, "SUPER_ADMIN");
  await page.goto("/users");
  await expect(
    page.getByRole("heading", { name: "Users & roles", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Change role for Alex Admin" }),
  ).toHaveCount(0);
  await page.getByLabel("Search users", { exact: true }).fill("Taylor");
  await expect(page.getByText("root@example.test")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Change role for Taylor Viewer" })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Change role for Taylor Viewer",
  });
  await dialog.getByLabel("Assigned role", { exact: true }).selectOption("5");
  await dialog.getByRole("button", { name: "Save role", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByText("Taylor Viewer now has the Staff role."),
  ).toBeVisible();
  await expect(
    page
      .getByRole("row")
      .filter({ hasText: "Taylor Viewer" })
      .getByText("Staff", { exact: true }),
  ).toBeVisible();
  expect(
    writes.find((write) => write.path.endsWith("/users/2/role"))?.body,
  ).toEqual({ roleId: 5 });
});

test("Viewer cannot open administration and Admin cannot assign Super Admin", async ({
  page,
}) => {
  await mockAccount(page);
  await page.goto("/users");
  await expect(
    page.getByRole("heading", { name: "Access restricted" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Users & roles", exact: true }),
  ).toHaveCount(0);
  await page.unrouteAll({ behavior: "wait" });
  await mockAccount(page, "ADMIN");
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Users & roles", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Change role for Root User" }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Change role for Taylor Viewer" })
    .click();
  await expect(
    page
      .getByRole("dialog")
      .getByRole("option", { name: "Super Admin", exact: true }),
  ).toHaveCount(0);
});
