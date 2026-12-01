export function resolveBackendUrls(
  configuredApiUrl: string | undefined,
  configuredSocketUrl: string | undefined,
  production: boolean,
) {
  const trimUrl = (value: string | undefined) =>
    value?.trim().replace(/\/+$/, "");
  let apiUrl = trimUrl(configuredApiUrl);
  if (!apiUrl) {
    if (production) {
      throw new Error(
        "NEXT_PUBLIC_API_URL is missing. Configure the production backend URL and rebuild the frontend.",
      );
    }
    apiUrl = "http://localhost:5001/api/v1";
  }

  return {
    apiUrl,
    socketUrl: trimUrl(configuredSocketUrl) || new URL(apiUrl).origin,
  };
}

// Keep direct process.env references so Next.js can inline public build values.
export const backendUrls = resolveBackendUrls(
  process.env.NEXT_PUBLIC_API_URL,
  process.env.NEXT_PUBLIC_WS_URL,
  process.env.NODE_ENV === "production",
);
