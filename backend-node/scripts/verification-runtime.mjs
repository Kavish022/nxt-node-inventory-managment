import "dotenv/config";
import { readFile } from "node:fs/promises";
import { spawn } from "node:child_process";
const fixture = JSON.parse(
  await readFile(".verification/database.json", "utf8"),
);
if (
  !/^flowstock_verify_[a-f0-9]{12}$/.test(fixture.name) ||
  new URL(fixture.url).pathname !== `/${fixture.name}`
)
  throw new Error("Use an isolated verification database");
const env = {
  ...process.env,
  DATABASE_URL: fixture.url,
  NODE_ENV: "test",
  PORT: "5100",
  JWT_SECRET: "verification-access-secret-123456",
  JWT_REFRESH_SECRET: "verification-refresh-secret-123456",
  RATE_LIMIT_MAX_REQUESTS: "10000",
  AUTH_RATE_LIMIT_MAX: "1000",
  CORS_ORIGIN: "http://localhost:3100,http://127.0.0.1:3100",
  APP_BASE_URL: "http://localhost:3100",
  ALLOW_PUBLIC_REGISTER: "true",
  STRIPE_SECRET_KEY: "",
  STRIPE_WEBHOOK_SECRET: "",
  RESEND_API_KEY: "",
  EMAIL_FROM: "",
};
const target = process.argv[2] === "seed" ? "prisma/seed.ts" : "src/server.ts";
const child = spawn(process.execPath, ["--import", "tsx", target], {
  env,
  stdio: "inherit",
});
process.on("SIGINT", () => child.kill());
process.on("SIGTERM", () => child.kill());
child.on("exit", (code) => process.exit(code ?? 0));
