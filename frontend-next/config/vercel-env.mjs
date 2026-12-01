/**
 * Public URLs are compiled into the browser bundle. Reject Vercel builds that
 * would send visitors to a backend running on their own computer.
 * Local development and local production builds can still use localhost.
 * @param {Record<string, string | undefined>} environment
 */
export function validateVercelEnvironment(environment) {
  if (environment.VERCEL !== "1") return;

  for (const key of ["NEXT_PUBLIC_API_URL", "NEXT_PUBLIC_WS_URL"]) {
    const value = environment[key]?.trim();
    const help = `${key}: set the public HTTPS backend URL in Vercel Environment Variables for this deployment's environment, then rebuild.`;
    if (!value) throw new Error(help);

    let url;
    try {
      url = new URL(value);
    } catch {
      throw new Error(help);
    }

    if (
      url.protocol !== "https:" ||
      url.hostname === "localhost" ||
      url.hostname.endsWith(".localhost") ||
      url.hostname.startsWith("127.") ||
      url.hostname === "[::1]" ||
      url.hostname === "0.0.0.0" ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    ) {
      throw new Error(help);
    }

    const path = url.pathname.replace(/\/$/, "");
    if (key === "NEXT_PUBLIC_API_URL" && !["/api", "/api/v1"].includes(path)) {
      throw new Error(`${key}: include the backend API path /api/v1.`);
    }
    if (key === "NEXT_PUBLIC_WS_URL" && path !== "") {
      throw new Error(`${key}: use the backend origin without /api/v1 or /socket.io.`);
    }
  }
}
