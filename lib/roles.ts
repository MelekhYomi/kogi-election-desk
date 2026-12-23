export const ROLES = {
  admin: "Admin",
  supervisor: "Supervisor",
  agent: "Server room agent",
  field: "Field agent",
  client: "Client (view only)",
} as const;
export type Role = keyof typeof ROLES;
export const isRole = (v: unknown): v is Role => typeof v === "string" && Object.hasOwn(ROLES, v);
