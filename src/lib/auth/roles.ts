export const APP_USER_ROLES = ["user", "admin"] as const;

export type AppUserRole = (typeof APP_USER_ROLES)[number];

export function isAppUserRole(value: unknown): value is AppUserRole {
  return typeof value === "string" && (APP_USER_ROLES as readonly string[]).includes(value);
}

export function normalizeAppUserRole(value: unknown): AppUserRole {
  return isAppUserRole(value) ? value : "user";
}
