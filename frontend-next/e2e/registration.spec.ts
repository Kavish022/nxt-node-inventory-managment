import { expect, Page, test } from "@playwright/test";

async function mockAuth(
  page: Page,
  registrationEnabled = true,
  duplicate = false,
) {
  let signedIn = false;
  let optionsUnavailable: number | "network" | false = false;
  const registrations: Record<string, unknown>[] = [];
  const user = {
    id: 901,
    name: "New Viewer",
    email: "new@example.com",
    role: "VIEWER",
    permissions: ["dashboard:read"],
    accountStatus: "ACTIVE",
  };
  await page.routeWebSocket(/\/socket\.io\//, (socket) => {
    socket.send(
      "0" +
        JSON.stringify({
          sid: "signup-test",
          upgrades: [],
          pingInterval: 25000,
          pingTimeout: 20000,
        }),
    );
    socket.onMessage((message) => {
      if (message === "40")
        socket.send("40" + JSON.stringify({ sid: "signup-test" }));
    });
  });
  await page.route(/\/api\/v1\//, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    let status = 200;
    let data: unknown = {};
    let message = "Operation successful";
    if (path.endsWith("/auth/options")) {
      if (optionsUnavailable === "network") {
        await route.abort("failed");
        return;
      }
      if (optionsUnavailable) {
        status = optionsUnavailable;
        message = "Temporarily unavailable";
      }
      data = { registrationEnabled, passwordRecoveryEnabled: false };
    } else if (path.endsWith("/auth/register")) {
      registrations.push(request.postDataJSON());
      if (!registrationEnabled) {
        status = 403;
        message = "Public registration is disabled";
      } else if (duplicate) {
        status = 409;
        message = "A user with this email already exists";
      } else {
        signedIn = true;
        status = 201;
        data = { user };
      }
    } else if (path.endsWith("/auth/login")) {
      signedIn = true;
      data = { user };
    } else if (path.endsWith("/auth/logout")) signedIn = false;
    else if (path.endsWith("/auth/csrf"))
      data = { csrfToken: "signup-test-token" };
    else if (path.endsWith("/auth/me")) {
      status = signedIn ? 200 : 401;
      data = user;
    } else if (path.endsWith("/auth/refresh")) status = 401;
    else if (path.endsWith("/dashboard/analytics"))
      data = {
        monthlyTrends: [],
        categoryDistribution: [],
        warehouseDistribution: [],
        lowStockAlerts: [],
      };
    else if (path.endsWith("/dashboard/recent-activities"))
      data = { stockMovements: [] };
    await route.fulfill({
      status,
      json: { success: status < 400, data, message },
    });
  });
  return {
    registrations,
    failOptions: (failed: number | "network" | false) => {
      optionsUnavailable = failed;
    },
  };
}

async function fillRegistration(page: Page) {
  await page
    .getByRole("button", { name: "Create Account", exact: true })
    .click();
  const form = page.getByRole("form", { name: "Create account", exact: true });
  await form.getByLabel("Full Name", { exact: true }).fill(" New Viewer ");
  await form
    .getByLabel("Email Address", { exact: true })
    .fill("NEW@example.com");
  await form.getByLabel("Password", { exact: true }).fill("Example@12345");
  await form
    .getByLabel("Confirm Password", { exact: true })
    .fill("Example@12345");
  return form;
}

test("validates signup, signs in a Viewer, persists across reload, logs out and signs back in", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  const { registrations } = await mockAuth(page);
  await page.goto("/login");
  const form = await fillRegistration(page);
  const submit = form.getByRole("button", {
    name: "Create Account",
    exact: true,
  });
  await expect(submit).toBeEnabled();
  await form.getByLabel("Full Name", { exact: true }).fill(" ");
  await form.getByLabel("Email Address", { exact: true }).fill("broken");
  await form.getByLabel("Password", { exact: true }).fill("short");
  await form.getByLabel("Confirm Password", { exact: true }).fill("different");
  await submit.click();
  await expect(form.getByLabel("Full Name", { exact: true })).toBeFocused();
  for (const label of [
    "Full Name",
    "Email Address",
    "Password",
    "Confirm Password",
  ])
    await expect(form.getByLabel(label, { exact: true })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  expect(registrations).toHaveLength(0);
  await form.getByLabel("Full Name", { exact: true }).fill(" New Viewer ");
  await form
    .getByLabel("Email Address", { exact: true })
    .fill("NEW@example.com");
  await form.getByLabel("Password", { exact: true }).fill("Example@12345");
  await form
    .getByLabel("Confirm Password", { exact: true })
    .fill("Example@12345");
  await submit.click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(
    page.getByRole("heading", { name: "Dashboard", exact: true }),
  ).toBeVisible();
  expect(registrations).toEqual([
    { name: "New Viewer", email: "new@example.com", password: "Example@12345" },
  ]);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Dashboard", exact: true }),
  ).toBeVisible();
  await expect(
    page.locator("header").getByText("VIEWER", { exact: true }),
  ).toBeVisible();
  await page.getByTitle("Log Out", { exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  const login = page.getByRole("form", { name: "Sign in", exact: true });
  await login
    .getByLabel("Email Address", { exact: true })
    .fill("new@example.com");
  await login.getByLabel("Password", { exact: true }).fill("Example@12345");
  await login.getByRole("button", { name: "Sign In", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("shows a duplicate email error and lets the user switch to sign in", async ({
  page,
}) => {
  await mockAuth(page, true, true);
  await page.goto("/login");
  const form = await fillRegistration(page);
  await form
    .getByRole("button", { name: "Create Account", exact: true })
    .click();
  await expect(
    form.getByText(
      "An account already uses this email. Sign in or use another email.",
    ),
  ).toBeVisible();
  await expect(form.getByLabel("Email Address", { exact: true })).toBeFocused();
  await expect(page).toHaveURL(/\/login$/);
  await page
    .getByRole("button", { name: "Sign In", exact: true })
    .first()
    .click();
  await expect(
    page
      .getByRole("form", { name: "Sign in", exact: true })
      .getByLabel("Email Address"),
  ).toHaveValue("NEW@example.com");
  await expect(
    page.getByText(
      "An account already uses this email. Sign in or use another email.",
    ),
  ).toHaveCount(0);
});

test("explains closed registration instead of leaving an unexplained disabled tab", async ({
  page,
}) => {
  const { registrations } = await mockAuth(page, false);
  await page.goto("/login");
  await page
    .getByRole("button", { name: "Create Account", exact: true })
    .click();
  await expect(
    page.getByText(
      "Account creation is currently closed. Please sign in or contact the workspace administrator.",
    ),
  ).toBeVisible();
  await expect(
    page
      .getByRole("form", { name: "Create account", exact: true })
      .getByRole("button", { name: "Create Account" }),
  ).toBeDisabled();
  expect(registrations).toHaveLength(0);
});

for (const failure of [404, 503, "network"] as const) {
  test(`allows registration when optional settings fail with ${failure}`, async ({
    page,
  }) => {
    const auth = await mockAuth(page);
    auth.failOptions(failure);
    await page.goto("/login");
    const form = await fillRegistration(page);
    await expect(
      page.getByText("Could not check account availability.", { exact: false }),
    ).toHaveCount(0);
    await form.getByRole("button", { name: "Create Account" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    expect(auth.registrations).toHaveLength(1);
  });
}

test("allows registration while optional settings are still loading", async ({
  page,
}) => {
  const auth = await mockAuth(page);
  let releaseOptions!: () => void;
  const optionsResponse = new Promise<void>((resolve) => {
    releaseOptions = resolve;
  });
  await page.route("**/auth/options", async (route) => {
    await optionsResponse;
    await route.fulfill({
      json: {
        success: true,
        data: { registrationEnabled: true, passwordRecoveryEnabled: false },
      },
    });
  });
  try {
    await page.goto("/login");
    const form = await fillRegistration(page);
    await form.getByRole("button", { name: "Create Account" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    expect(auth.registrations).toHaveLength(1);
  } finally {
    releaseOptions();
  }
});

test("shows the server rejection when registration is closed and settings cannot load", async ({
  page,
}) => {
  const auth = await mockAuth(page, false);
  auth.failOptions(503);
  await page.goto("/login");
  const form = await fillRegistration(page);
  await form.getByRole("button", { name: "Create Account" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Public registration is disabled" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
  expect(auth.registrations).toHaveLength(1);
});
