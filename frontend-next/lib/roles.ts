import { RoleName } from "@/types";

export const roleDescriptions: Record<RoleName, string> = {
  SUPER_ADMIN: "Full access to the workspace, users, roles and settings.",
  ADMIN: "Administrative access to operations and user management.",
  INVENTORY_MANAGER: "Manage catalog, stock and purchasing workflows.",
  WAREHOUSE_MANAGER: "Manage warehouse stock and order fulfillment.",
  STAFF: "Carry out permitted daily inventory and order tasks.",
  VIEWER:
    "Read-only access to products, inventory metrics and reports. Ask an administrator if you need editing access.",
};

export function roleLabel(role: string) {
  return role
    .toLowerCase()
    .split("_")
    .map((word) => word[0]?.toUpperCase() + word.slice(1))
    .join(" ");
}
