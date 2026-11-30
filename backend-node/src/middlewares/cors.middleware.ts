import cors from "cors";
import { env } from "../config/env";

const allowedOrigins = env.CORS_ORIGIN
  ? env.CORS_ORIGIN.split(",")
      .map((origin) => origin.trim())
      .filter(Boolean)
  : [];

export const corsMiddleware = cors({
  origin: (origin, callback) => {
    // 1. Non-browser requests (mobile apps, Postman, server-to-server)
    if (!origin) {
      callback(null, true);
      return;
    }

    // 3. Exact origin match
    if (allowedOrigins.includes(origin)) {
      callback(null, true);
      return;
    }

    // 6. Safe deny without crashing the process
    callback(null, false);
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "X-CSRF-Token",
    "Idempotency-Key",
    "x-requested-with",
    "Accept",
  ],
  exposedHeaders: ["Set-Cookie"],
});
