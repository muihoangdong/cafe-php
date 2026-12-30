export const USER = 1;
export const ADMIN = 2;
export function isAdmin(role: unknown) {
  return role === ADMIN;
}
export function storedRole(role: unknown) {
  return role === "admin" || isAdmin(role) ? ADMIN : USER;
}
