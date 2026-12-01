import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

const repository = vi.hoisted(() => ({
  findByEmail: vi.fn(),
  findByIdWithRole: vi.fn(),
  findRoleByName: vi.fn(),
  createUser: vi.fn(),
  saveRefreshToken: vi.fn(),
  updateLastLogin: vi.fn(),
  revokeRefreshToken: vi.fn(),
}));
vi.mock("../modules/auth/auth.repository", () => ({
  AuthRepository: repository,
}));

import { createApp } from "../app";
import { env } from "../config/env";

const initialRegistration = env.ALLOW_PUBLIC_REGISTER;
const app = createApp();
const input = {
  name: " New Viewer ",
  email: " NEW@example.com ",
  password: "Example@12345",
};

describe("Create account through the HTTP API", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    env.ALLOW_PUBLIC_REGISTER = true;
    repository.findRoleByName.mockResolvedValue({ id: 6, name: "VIEWER" });
    repository.createUser.mockImplementation(async (data) => {
      const user = {
        ...data,
        id: 900,
        role: {
          name: "VIEWER",
          permissions: [{ permission: { key: "dashboard:read" } }],
        },
        accountStatus: "ACTIVE",
        deletedAt: null,
        avatarUrl: null,
        createdAt: new Date(),
      };
      repository.findByEmail.mockResolvedValue(user);
      repository.findByIdWithRole.mockResolvedValue(user);
      return user;
    });
  });
  afterEach(() => {
    env.ALLOW_PUBLIC_REGISTER = initialRegistration;
  });

  it("advertises the registration setting and enforces an explicit closure", async () => {
    expect(
      (await request(app).get("/api/v1/auth/options")).body.data
        .registrationEnabled,
    ).toBe(true);
    env.ALLOW_PUBLIC_REGISTER = false;
    expect(
      (await request(app).get("/api/v1/auth/options")).body.data
        .registrationEnabled,
    ).toBe(false);
    const response = await request(app)
      .post("/api/v1/auth/register")
      .send(input);
    expect(response.status).toBe(403);
    expect(repository.createUser).not.toHaveBeenCalled();
  });

  it("rejects malformed registration fields before creating an account", async () => {
    const response = await request(app)
      .post("/api/v1/auth/register")
      .send({ name: " ", email: "bad", password: "short" });
    expect(response.status).toBe(400);
    expect(
      response.body.details
        .map((detail: { path: string }) => detail.path)
        .sort(),
    ).toEqual(["email", "name", "password"]);
    expect(repository.createUser).not.toHaveBeenCalled();
  });

  it("normalizes identity, hashes the password, issues cookies and restores the Viewer session", async () => {
    const agent = request.agent(app);
    const response = await agent
      .post("/api/v1/auth/register")
      .send({ ...input, role: "SUPER_ADMIN", roleId: 1 });
    expect(response.status).toBe(201);
    expect(response.body.data.user).toMatchObject({
      name: "New Viewer",
      email: "new@example.com",
      role: "VIEWER",
    });
    expect(response.body.data.tokens).toBeUndefined();
    expect(response.body.data.user.passwordHash).toBeUndefined();
    expect(response.headers["set-cookie"]).toHaveLength(3);
    for (const cookie of response.headers["set-cookie"] as unknown as string[])
      expect(cookie).toContain("HttpOnly");
    const created = repository.createUser.mock.calls[0][0];
    expect(created.role).toEqual({ connect: { id: 6 } });
    expect(created.passwordHash).not.toBe(input.password);
    expect(created.password).toBeUndefined();
    expect(repository.saveRefreshToken).toHaveBeenCalledOnce();
    const me = await agent.get("/api/v1/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.data.role).toBe("VIEWER");
    const csrf = await agent.get("/api/v1/auth/csrf");
    expect(
      (
        await agent
          .post("/api/v1/auth/logout")
          .set("X-CSRF-Token", csrf.body.data.csrfToken)
      ).status,
    ).toBe(200);
    expect((await agent.get("/api/v1/auth/me")).status).toBe(401);
    const login = await agent
      .post("/api/v1/auth/login")
      .send({ email: "new@example.com", password: input.password });
    expect(login.status).toBe(200);
    expect(login.body.data.user.role).toBe("VIEWER");
  });

  it("reports an existing email without creating a second account", async () => {
    await request(app).post("/api/v1/auth/register").send(input);
    const response = await request(app)
      .post("/api/v1/auth/register")
      .send(input);
    expect(response.status).toBe(409);
    expect(response.body.message).toContain("email already exists");
    expect(repository.createUser).toHaveBeenCalledOnce();
  });
});
