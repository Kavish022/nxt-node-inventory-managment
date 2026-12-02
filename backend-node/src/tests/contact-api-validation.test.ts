import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
const repository = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("../modules/supplier/supplier.service", () => ({
  SupplierService: repository,
}));
vi.mock("../middlewares/auth.middleware", () => ({
  authenticate: (req: { user?: unknown }, _res: unknown, next: () => void) => {
    req.user = { id: 1, permissions: [] };
    next();
  },
  requirePermission: () => (_req: unknown, _res: unknown, next: () => void) =>
    next(),
}));
import { createApp } from "../app";
const app = createApp();
const post = (body: unknown) =>
  request(app)
    .post("/api/v1/suppliers")
    .set("Cookie", "csrf_token=validation-test")
    .set("X-CSRF-Token", "validation-test")
    .send(body);
describe("Contact API rejects invalid data before domain writes", () => {
  beforeEach(() => vi.clearAllMocks());
  it("returns a phone field error without invoking the service", async () => {
    const response = await post({ name: "Acme Supplies", phone: "letters123" });
    expect(response.status).toBe(400);
    expect(response.body.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: "phone" })]),
    );
    expect(repository.create).not.toHaveBeenCalled();
  });
  it("passes normalized valid values to the service", async () => {
    repository.create.mockResolvedValue({ id: 1, name: "Acme Supplies" });
    const response = await post({
      name: "  Acme Supplies  ",
      email: " SALES@example.com ",
      phone: "+91 98765 43210",
    });
    expect(response.status).toBe(201);
    expect(repository.create).toHaveBeenCalledExactlyOnceWith({
      name: "Acme Supplies",
      email: "sales@example.com",
      phone: "+91 98765 43210",
    });
  });
});
