export const AUTH_CONFIG = Object.freeze({
  productionOrigin: "https://erp.skydio.id",
  requestTimeoutMs: 8000,
  refreshBeforeExpirySeconds: 60,
  heartbeatIntervalMs: 30000,
  defaultEmailDomain: "skydio.id",
  superAdminEmail: "bell@skydio.id",
  websiteAdminEmail: "skyadmin@skydio.id",
  cookieNames: Object.freeze({
    access: "skydio_erp_access",
    refresh: "skydio_erp_refresh"
  })
});

export function normalizeUsername(username) {
  if (typeof username !== "string") return null;

  const value = username.trim().toLowerCase();

  if (!value || value.length > 254) return null;

  const email = value.includes("@")
    ? value
    : `${value}@${AUTH_CONFIG.defaultEmailDomain}`;

  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    && email.length <= 254
    ? email
    : null;
}