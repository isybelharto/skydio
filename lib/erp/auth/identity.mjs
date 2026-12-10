import { AUTH_CONFIG } from "./config.mjs";
import { AuthServiceError } from "./supabase.mjs";

const UUID =
  /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

function deny() {
  throw new AuthServiceError(
    403,
    "This account does not have ERP access."
  );
}

export function createIdentityService({
  client,
  websiteAdminEmails = [],
  now = Date.now
}) {
  if (typeof client?.request !== "function") {
    throw new Error("Authentication client is required.");
  }

  const websiteAllowlist = new Set(
    websiteAdminEmails
      .filter(value => typeof value === "string")
      .map(value => value.trim().toLowerCase())
  );

  async function verify(token) {
    if (
      typeof token !== "string" ||
      !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)
    ) {
      throw new AuthServiceError(
        401,
        "Invalid authentication session."
      );
    }

    const user = await client.request(
      "/auth/v1/user",
      { token }
    );

    if (
      !user ||
      !UUID.test(user.id || "") ||
      user.is_anonymous === true ||
      typeof user.email !== "string" ||
      !user.email_confirmed_at
    ) {
      deny();
    }

    const email = user.email.trim().toLowerCase();
    const userId = encodeURIComponent(user.id);

    function identity(accountType, member = false) {
      return Object.freeze({
        id: user.id,
        email,
        username: email.split("@")[0],
        accountType,
        member
      });
    }

    if (email === AUTH_CONFIG.superAdminEmail) {
      const rows = await client.request(
        "/rest/v1/erp_ceo?select=user_id&user_id=eq." +
          userId,
        { token }
      );

      if (
        !Array.isArray(rows) ||
        rows.length !== 1 ||
        rows[0]?.user_id !== user.id
      ) {
        deny();
      }

      return identity("super_admin");
    }

    if (email === AUTH_CONFIG.websiteAdminEmail) {
      if (!websiteAllowlist.has(email)) {
        deny();
      }

      return identity("website_admin");
    }

    if (user.app_metadata?.pm_team_member !== true) {
      deny();
    }

    const contracts = await client.request(
      "/rest/v1/pm_team_accounts" +
        "?select=user_id,starts_at,expires_at" +
        "&user_id=eq." + userId,
      { token }
    );

    const currentTime = now();

    if (
      !Number.isFinite(currentTime) ||
      !Array.isArray(contracts) ||
      !contracts.some(contract =>
        contract.user_id === user.id &&
        Date.parse(contract.starts_at) <= currentTime &&
        currentTime < Date.parse(contract.expires_at)
      )
    ) {
      deny();
    }

    return identity("employee", true);
  }

  return Object.freeze({ verify });
}