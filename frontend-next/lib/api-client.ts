import axios from "axios";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001/api/v1";

// Pure HttpOnly Cookie-Based API Client (Zero localStorage token exposure)
export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

let csrfRequest: Promise<string> | null = null;
apiClient.interceptors.request.use(async (config) => {
  const method = config.method?.toUpperCase() ?? "GET";
  const publicAuth =
    /^\/auth\/(login|register|refresh|forgot-password|reset-password)$/.test(
      config.url ?? "",
    );
  if (!["GET", "HEAD", "OPTIONS"].includes(method) && !publicAuth) {
    csrfRequest ??= apiClient
      .get("/auth/csrf")
      .then((res) => res.data.data.csrfToken as string)
      .finally(() => {
        csrfRequest = null;
      });
    config.headers.set("X-CSRF-Token", await csrfRequest);
    if (!config.headers.has("Idempotency-Key"))
      config.headers.set(
        "Idempotency-Key",
        crypto.randomUUID?.() ??
          Array.from(crypto.getRandomValues(new Uint8Array(16)), (value) =>
            value.toString(16).padStart(2, "0"),
          ).join(""),
      );
  }
  return config;
});

let isRefreshing = false;
let failedQueue: Array<{
  resolve: (value?: unknown) => void;
  reject: (reason?: unknown) => void;
}> = [];

const processQueue = (error: unknown, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (!originalRequest) return Promise.reject(error);
    if (
      error.response?.status === 403 &&
      error.response.data?.message === "Invalid or missing CSRF token" &&
      !originalRequest._csrfRetry
    ) {
      originalRequest._csrfRetry = true;
      return apiClient(originalRequest);
    }

    // When 401 occurs and not already retried or login, trigger HttpOnly refresh token rotation
    if (
      error.response?.status === 401 &&
      !originalRequest._retry &&
      !originalRequest.url?.includes("/auth/login")
    ) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then(() => apiClient(originalRequest))
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        await axios.post(
          `${API_BASE_URL}/auth/refresh`,
          {},
          { withCredentials: true },
        );
        processQueue(null);
        return apiClient(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        if (
          typeof window !== "undefined" &&
          !window.location.pathname.startsWith("/login")
        ) {
          window.location.href = "/login";
        }
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  },
);
