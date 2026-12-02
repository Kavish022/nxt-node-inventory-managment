import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

const mocks = vi.hoisted(() => ({
  session: {
    id: 1,
    role: "SUPER_ADMIN",
    permissions: ["users:read", "users:write"],
  },
  tx: {
    $queryRaw: vi.fn(),
    user: { findFirst: vi.fn(), update: vi.fn() },
    role: { findUnique: vi.fn() },
    auditLog: { create: vi.fn() },
  },
  db: {
    $transaction: vi.fn(),
    role: { findMany: vi.fn() },
    user: { findMany: vi.fn(), count: vi.fn() },
  },
  room: vi.fn(),
  disconnect: vi.fn(),
}));
vi.mock("../config/db", () => ({ prisma: mocks.db }));
vi.mock("../socket", () => ({ getSocketServer: () => ({ in: mocks.room }) }));
vi.mock("../middlewares/auth.middleware", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../middlewares/auth.middleware")>()),
  authenticate: (req: { user: unknown }, _res: unknown, next: () => void) => {
    req.user = mocks.session;
    next();
  },
}));
import { createApp } from "../app";
import { UserService } from "../modules/user/user.service";
import { updateUserProfileSchema } from "../modules/user/user.validation";

const app = createApp();
const actor = (role = "SUPER_ADMIN", permissions = ["users:write"]) => ({
  id: 1,
  role: {
    name: role,
    permissions: permissions.map((key) => ({ permission: { key } })),
  },
});
const target = {
  id: 2,
  name: "New Viewer",
  roleId: 6,
  role: { id: 6, name: "VIEWER" },
};
const patch = (body: unknown, id = 2) =>
  request(app)
    .patch(`/api/v1/users/${id}/role`)
    .set("Cookie", "csrf_token=user-test")
    .set("X-CSRF-Token", "user-test")
    .send(body);

describe("User role administration", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.session = {
      id: 1,
      role: "SUPER_ADMIN",
      permissions: ["users:read", "users:write"],
    };
    mocks.db.$transaction.mockImplementation((work) => work(mocks.tx));
    mocks.tx.user.findFirst.mockImplementation(({ where }) =>
      where.id === 1 ? actor() : target,
    );
    mocks.tx.role.findUnique.mockResolvedValue({ id: 5, name: "STAFF" });
    mocks.tx.user.update.mockResolvedValue({
      ...target,
      roleId: 5,
      role: { id: 5, name: "STAFF" },
    });
    mocks.room.mockReturnValue({ disconnectSockets: mocks.disconnect });
    mocks.db.role.findMany.mockResolvedValue([]);
  });

  it("blocks Viewers from both user listing and role writes", async () => {
    mocks.session = { id: 2, role: "VIEWER", permissions: [] };
    expect((await request(app).get("/api/v1/users")).status).toBe(403);
    expect((await request(app).get("/api/v1/users/roles")).status).toBe(403);
    expect((await patch({ roleId: 5 })).status).toBe(403);
    expect(mocks.db.$transaction).not.toHaveBeenCalled();
  });

  it("validates role payloads and blocks profile privilege injection", async () => {
    expect((await patch({ roleId: -1 })).status).toBe(400);
    expect((await patch({ roleId: 5, accountStatus: "ACTIVE" })).status).toBe(
      400,
    );
    expect(mocks.db.$transaction).not.toHaveBeenCalled();
    expect(
      updateUserProfileSchema.parse({ name: "Viewer", roleId: 1 }),
    ).toEqual({ name: "Viewer" });
  });

  it("locks both accounts, commits the new role and audit together, then disconnects old socket rooms", async () => {
    const response = await patch({ roleId: 5 });
    expect(response.status).toBe(200);
    expect(response.body.data.role.name).toBe("STAFF");
    expect(mocks.tx.$queryRaw).toHaveBeenCalledOnce();
    expect(mocks.db.$transaction.mock.calls[0][1].isolationLevel).toBe(
      "ReadCommitted",
    );
    expect(mocks.tx.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 1,
        entityId: "2",
        metadata: { previousRole: "VIEWER", newRole: "STAFF" },
      }),
    });
    expect(mocks.room).toHaveBeenCalledWith("user:2");
    expect(mocks.disconnect).toHaveBeenCalledWith(true);
  });

  it("prevents changing your own role", async () => {
    expect((await patch({ roleId: 5 }, 1)).status).toBe(403);
    expect(mocks.db.$transaction).not.toHaveBeenCalled();
  });

  it("rechecks administrator permissions inside the transaction", async () => {
    mocks.tx.user.findFirst.mockImplementation(({ where }) =>
      where.id === 1 ? actor("VIEWER", []) : target,
    );
    await expect(UserService.updateRole(1, 2, 5)).rejects.toMatchObject({
      statusCode: 403,
    });
    expect(mocks.tx.user.update).not.toHaveBeenCalled();
    expect(mocks.disconnect).not.toHaveBeenCalled();
  });

  it.each(["assign", "demote"])(
    "prevents an Admin from %s Super Admin access",
    async (operation) => {
      mocks.tx.user.findFirst.mockImplementation(({ where }) =>
        where.id === 1
          ? actor("ADMIN")
          : operation === "demote"
            ? { ...target, role: { name: "SUPER_ADMIN" } }
            : target,
      );
      if (operation === "assign")
        mocks.tx.role.findUnique.mockResolvedValue({
          id: 1,
          name: "SUPER_ADMIN",
        });
      await expect(
        UserService.updateRole(1, 2, operation === "assign" ? 1 : 5),
      ).rejects.toMatchObject({ statusCode: 403 });
      expect(mocks.tx.user.update).not.toHaveBeenCalled();
    },
  );

  it("allows an Admin to assign Staff access to a Viewer", async () => {
    mocks.tx.user.findFirst.mockImplementation(({ where }) =>
      where.id === 1 ? actor("ADMIN") : target,
    );
    await expect(UserService.updateRole(1, 2, 5)).resolves.toMatchObject({
      role: { name: "STAFF" },
    });
  });

  it("does not disconnect a user when the transaction rolls back", async () => {
    mocks.db.$transaction.mockImplementation(async (work) => {
      await work(mocks.tx);
      throw new Error("rollback");
    });
    await expect(UserService.updateRole(1, 2, 5)).rejects.toThrow("rollback");
    expect(mocks.disconnect).not.toHaveBeenCalled();
  });

  it("excludes Super Admin from an Admin's assignable roles", async () => {
    mocks.session.role = "ADMIN";
    expect((await request(app).get("/api/v1/users/roles")).status).toBe(200);
    expect(mocks.db.role.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { name: { not: "SUPER_ADMIN" } } }),
    );
  });

  it("supports removing an avatar and rejects non-image URL protocols without throwing", () => {
    expect(updateUserProfileSchema.parse({ avatarUrl: null })).toEqual({
      avatarUrl: null,
    });
    expect(
      updateUserProfileSchema.safeParse({ avatarUrl: "not-a-url" }).success,
    ).toBe(false);
    expect(
      updateUserProfileSchema.safeParse({ avatarUrl: "javascript:alert(1)" })
        .success,
    ).toBe(false);
  });
});
