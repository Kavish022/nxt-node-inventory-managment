import { describe, expect, it } from "vitest";
import { validateVercelEnvironment } from "../../config/vercel-env.mjs";

const valid = {
  VERCEL: "1",
  NEXT_PUBLIC_API_URL: "https://inventory.onrender.com/api/v1",
  NEXT_PUBLIC_WS_URL: "https://inventory.onrender.com",
};

describe("Vercel build environment", () => {
  it("allows local builds to use local development URLs", () => {
    expect(() => validateVercelEnvironment({})).not.toThrow();
  });

  it("accepts configured public backend URLs", () => {
    expect(() => validateVercelEnvironment(valid)).not.toThrow();
  });

  it.each(["NEXT_PUBLIC_API_URL", "NEXT_PUBLIC_WS_URL"])(
    "rejects missing %s instead of compiling the localhost fallback",
    (key) => {
      expect(() => validateVercelEnvironment({ ...valid, [key]: "" })).toThrow(key);
    },
  );

  it.each([
    "http://localhost:5001/api/v1",
    "https://localhost:5001/api/v1",
    "https://127.0.0.1:5001/api/v1",
    "https://[::1]:5001/api/v1",
    "not-a-url",
    "https://inventory.onrender.com/api/v1?secret=value",
  ])("rejects an invalid hosted API URL: %s", (url) => {
    expect(() =>
      validateVercelEnvironment({ ...valid, NEXT_PUBLIC_API_URL: url }),
    ).toThrow("NEXT_PUBLIC_API_URL");
  });

  it("requires the API path for HTTP and the origin for sockets", () => {
    expect(() =>
      validateVercelEnvironment({ ...valid, NEXT_PUBLIC_API_URL: valid.NEXT_PUBLIC_WS_URL }),
    ).toThrow("/api/v1");
    expect(() =>
      validateVercelEnvironment({ ...valid, NEXT_PUBLIC_WS_URL: valid.NEXT_PUBLIC_API_URL }),
    ).toThrow("without /api/v1");
  });
});
