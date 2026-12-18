import axios from "axios";

export function extractFieldErrors(error: unknown): Record<string, string> {
  if (!axios.isAxiosError(error)) return {};
  const details = error.response?.data?.details;
  if (!Array.isArray(details)) return {};

  const map: Record<string, string> = {};
  for (const item of details) {
    if (item?.path && item?.message && !map[item.path]) {
      map[item.path] = String(item.message);
    }
  }
  return map;
}
