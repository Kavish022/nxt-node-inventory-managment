import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import express, { Response } from "express";
import cookieParser from "cookie-parser";
const repository = vi.hoisted(() => ({
  findByEmail: vi.fn(),
  findRoleByName: vi.fn(),
  createUser: vi.fn(),
  saveRefreshToken: vi.fn(),
}));
vi.mock("../modules/auth/auth.repository", () => ({
  AuthRepository: repository,
}));
import { AuthService } from "../modules/auth/auth.service";
import { AuthController } from "../modules/auth/auth.controller";
import { csrfProtection } from "../middlewares/csrf.middleware";
import { generateRefreshToken } from "../utils/jwt.utils";
import { env } from "../config/env";
describe("Session boundaries", () => {
  beforeEach(() => vi.clearAllMocks());
  it("never assigns public registrations an administrator role", async () => {
    const previous = env.ALLOW_PUBLIC_REGISTER;
    env.ALLOW_PUBLIC_REGISTER = true;
    repository.findRoleByName.mockResolvedValue({ id: 6, name: "VIEWER" });
    repository.createUser.mockResolvedValue({
      id: 100,
      name: "New user",
      email: "new@example.invalid",
      role: { name: "VIEWER", permissions: [] },
    });
    try {
      await AuthService.register({
        name: "New user",
        email: "new@example.invalid",
        password: "Example@12345",
      });
      expect(repository.findRoleByName).toHaveBeenCalledExactlyOnceWith(
        "VIEWER",
      );
      expect(repository.createUser.mock.calls[0][0].role.connect.id).toBe(6);
    } finally {
      env.ALLOW_PUBLIC_REGISTER = previous;
    }
  });
  it("issues distinct refresh tokens even within the same second", () => {
    expect(
      generateRefreshToken({ id: 1, email: "a@example.invalid" }),
    ).not.toBe(generateRefreshToken({ id: 1, email: "a@example.invalid" }));
  });
  it("returns a cookie session without exposing its tokens in JSON", async () => {
    vi.spyOn(AuthService, "login").mockResolvedValueOnce({
      user: { id: 1 } as never,
      tokens: { accessToken: "access", refreshToken: "refresh" },
    });
    const app = express().use(express.json());
    app.post("/login", (req, res, next) => {
      void AuthController.login(req, res, next);
    });
    const response = await request(app).post("/login").send({});
    expect(response.body.data.tokens).toBeUndefined();
    expect(response.headers["set-cookie"]).toHaveLength(3);
  });
  it("requires matching CSRF tokens for both API aliases and rejects untrusted origins", async () => {
    const app = express().use(cookieParser()).use(csrfProtection);
    app.post(
      ["/api/inventory/adjust", "/api/v1/inventory/adjust", "/api/auth/login"],
      (_req, res: Response) => {
        res.sendStatus(204);
      },
    );
    app.use((_err: unknown, _req: unknown, res: Response, _next: unknown) => {
      res.sendStatus(403);
    });
    expect((await request(app).post("/api/inventory/adjust")).status).toBe(403);
    expect(
      (
        await request(app)
          .post("/api/v1/inventory/adjust")
          .set("Cookie", "csrf_token=abc")
          .set("X-CSRF-Token", "abc")
      ).status,
    ).toBe(204);
    expect(
      (
        await request(app)
          .post("/api/auth/login")
          .set("Origin", "https://untrusted.invalid")
      ).status,
    ).toBe(403);
  });
});
