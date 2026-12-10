import { normalizeUsername } from "./config.mjs";
import { generateSessionId, isValidSessionId, SESSION_POLICY } from "./cookies.mjs";
import { hashSessionId } from "./crypto.mjs";
import { createIdentityService } from "./identity.mjs";
import { AuthServiceError } from "./supabase.mjs";
import { ERP_MODULES, isErpModule } from "../routes.mjs";
import { updateProfile } from "./profile.mjs";

const unauthorized = () => new AuthServiceError(401, "Sesi tidak aktif.");
const denied = () => new AuthServiceError(403, "Akses tidak diizinkan.");

export function createErpAuth({ client, store, crypto, websiteAdminEmails, trackTeamSessions = false, now = Date.now }) {
  const identity = createIdentityService({ client, websiteAdminEmails, now });
  const pending = new Map();

  function recordTeamEvent(token, action) {
    return client.request("/functions/v1/pm-team", {
      method: "POST", token, localTeamOrigin: true, body: { action }
    });
  }

  function observeTeamEvent(token, action) {
    return recordTeamEvent(token, action).catch(() => {
      // Tracking has a bounded timeout. Session access is still controlled by the account contract.
      console.warn("ERP usage tracking failed:", action);
    });
  }

  function seal(tokens, hash) {
    return {
      encryptedAccessToken: crypto.encrypt(tokens.access_token, hash, "access"),
      encryptedRefreshToken: crypto.encrypt(tokens.refresh_token, hash, "refresh")
    };
  }

  async function login(username, password) {
    const email = normalizeUsername(username);
    if (!email || typeof password !== "string" || !password || password.length > 4096) {
      throw new AuthServiceError(400, "Periksa username dan kata sandi.");
    }
    const tokens = await client.request("/auth/v1/token?grant_type=password", {
      method: "POST", body: { email, password }
    });
    const user = await identity.verify(tokens.access_token);
    const id = generateSessionId(), hash = hashSessionId(id), createdAt = now();
    await store.purgeExpired(createdAt);
    await store.create({ sessionHash: hash, userId: user.id, createdAt,
      expiresAt: createdAt + SESSION_POLICY.maxAgeSeconds * 1000, ...seal(tokens, hash) });
    if (trackTeamSessions && user.member) await observeTeamEvent(tokens.access_token, "open");
    return { id, user };
  }

  async function verify(hash) {
    const record = await store.find(hash);
    const time = now();
    if (!record || record.revokedAt !== null || record.expiresAt <= time ||
        time - record.lastSeenAt >= SESSION_POLICY.idleTimeoutSeconds * 1000) throw unauthorized();
    let token = crypto.decrypt(record.encryptedAccessToken, hash, "access");
    let user, patch = {};
    try {
      user = await identity.verify(token);
    } catch (error) {
      if (error.status !== 401) throw error;
      const tokens = await client.request("/auth/v1/token?grant_type=refresh_token", {
        method: "POST", body: { refresh_token: crypto.decrypt(record.encryptedRefreshToken, hash, "refresh") }
      });
      token = tokens.access_token;
      user = await identity.verify(token);
      patch = seal(tokens, hash);
    }
    if (user.id !== record.userId) throw unauthorized();
    try {
      await store.update(hash, record.revision, patch, now());
    } catch (error) {
      if (["SESSION_REVOKED","SESSION_EXPIRED","SESSION_NOT_FOUND","REVISION_CONFLICT"].includes(error.code)) throw unauthorized();
      throw error;
    }
    return { user, token };
  }

  async function authenticate(id) {
    if (!isValidSessionId(id)) throw unauthorized();
    const hash = hashSessionId(id);
    // Concurrent page and API reads share one token verification and rotation.
    if (!pending.has(hash)) pending.set(hash, verify(hash).finally(() => pending.delete(hash)));
    return pending.get(hash);
  }

  async function authorize(session, module, project = null, edit = false) {
    if (!isErpModule(module) && module !== "dashboard") throw denied();
    if (module === "dashboard" && project !== null) throw denied();
    if (session.user.accountType === "super_admin") return;
    if (session.user.accountType === "website_admin") {
      if (module === "website" && project === null) return;
      throw denied();
    }
    // The caller's bearer token invokes the existing account, contract and expiry RLS policy.
    const grants = await client.request("/rest/v1/erp_module_grants?select=module,project_id,can_edit&module=eq." + module, { token: session.token });
    if (!Array.isArray(grants) || !grants.some(g => g.module === module &&
        (g.project_id === "" || (project !== null && g.project_id === project)) &&
        (!edit || g.can_edit === true))) throw denied();
  }

  async function navigation(session) {
    if (session.user.accountType === "super_admin") return ERP_MODULES.map(({ id, path }) => ({ id, href: path }));
    if (session.user.accountType === "website_admin") return [{ id: "website", href: "/website" }];

    // The caller's RLS scope includes only grants for an active, unexpired contract and access period.
    const grants = [];
    for (let offset = 0; ; offset += 200) {
      const page = await client.request("/rest/v1/erp_module_grants?select=module,project_id&order=id&limit=200&offset=" + offset, { token: session.token });
      grants.push(...page);
      if (page.length < 200) break;
    }
    const links = ERP_MODULES.flatMap(({ id, path }) => {
      if (id === "website") return [];
      const scopes = grants.filter(grant => grant.module === id)
        .map(grant => grant.project_id).filter(project => project === "" || (typeof project === "string" && /^[\w-]{1,180}$/.test(project)));
      if (!scopes.length) return [];
      return [{ id, href: id === "project" || scopes.includes("") ? path : path + "?project=" + encodeURIComponent(scopes[0]) }];
    });
    return grants.some(grant=>grant.module==="dashboard"&&grant.project_id==="")?
      [{id:"dashboard",href:"/dashboard"},...links]:links;
  }

  async function heartbeat(id) {
    const { user, token } = await authenticate(id);
    if (trackTeamSessions && user.member) await recordTeamEvent(token, "beat");
  }

  async function changeProfile(id, body) {
    const { token } = await authenticate(id);
    const result = await updateProfile(client, token, body);
    if (body.operation === "password") await logout(id);
    return result;
  }

  async function logout(id) {
    if (!isValidSessionId(id)) return;
    const hash = hashSessionId(id);
    const record = trackTeamSessions ? await store.find(hash) : null;
    if (!await store.revoke(hash, now()) || !record) return;
    try {
      const token = crypto.decrypt(record.encryptedAccessToken, hash, "access");
      const user = await identity.verify(token);
      if (user.member) await observeTeamEvent(token, "close");
    } catch {
      // Revocation remains effective when the provider no longer accepts an expired token.
    }
  }

  return { login, authenticate, authorize, navigation, changeProfile, heartbeat, logout };
}
