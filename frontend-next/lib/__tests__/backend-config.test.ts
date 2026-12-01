import { describe, expect, it } from "vitest";
import { resolveBackendUrls } from "../backend-config";

describe("Frontend backend URLs", () => {
  it("uses localhost by default only during development", () => {
    expect(resolveBackendUrls(undefined, undefined, false)).toEqual({
      apiUrl: "http://localhost:5001/api/v1",
      socketUrl: "http://localhost:5001",
    });
    expect(() => resolveBackendUrls(undefined, undefined, true)).toThrow(
      "NEXT_PUBLIC_API_URL",
    );
  });

  it("uses Render for API requests and sockets with production configuration", () => {
    expect(
      resolveBackendUrls(
        "https://nxt-node-inventory-managment.onrender.com/api/v1",
        undefined,
        true,
      ),
    ).toEqual({
      apiUrl: "https://nxt-node-inventory-managment.onrender.com/api/v1",
      socketUrl: "https://nxt-node-inventory-managment.onrender.com",
    });
  });

  it("honors configured endpoints and removes whitespace and trailing slashes", () => {
    expect(
      resolveBackendUrls(
        " https://custom-api.example.com/api/v1/ ",
        " https://custom-socket.example.com/ ",
        true,
      ),
    ).toEqual({
      apiUrl: "https://custom-api.example.com/api/v1",
      socketUrl: "https://custom-socket.example.com",
    });
  });
});
