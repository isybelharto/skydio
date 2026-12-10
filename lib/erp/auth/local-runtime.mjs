import { randomBytes } from "node:crypto";
import { createSessionCrypto } from "./crypto.mjs";
import { createMemorySessionStore } from "./memory-session-store.mjs";
import { createSupabaseAuthClient, AuthServiceError } from "./supabase.mjs";
import { createErpAuth } from "./service.mjs";
import { createSessionHttp } from "./http.mjs";

export function localRuntime() {
  if (process.env.NODE_ENV !== "development") throw new AuthServiceError(503, "Penyimpanan sesi ERP belum dikonfigurasi.");
  const key = Symbol.for("skydio.erp.local.session.runtime");
  if (globalThis[key]) return globalThis[key];
  const url = new URL(process.env.ERP_LOCAL_SUPABASE_URL || "http://127.0.0.1:54321");
  if (!["127.0.0.1","localhost","[::1]"].includes(url.hostname) ||
      !["http:","https:"].includes(url.protocol) || url.origin !== url.href.slice(0,-1)) {
    throw new Error("ERP requires a local provider origin.");
  }
  const client = createSupabaseAuthClient({
    projectUrl: "https://local.invalid", publishableKey: process.env.ERP_LOCAL_SUPABASE_PUBLISHABLE_KEY,
    fetchImpl: (endpoint, options) => {
      const path = new URL(endpoint);
      return fetch(url.origin + path.pathname + path.search, options);
    }
  });
  const auth = createErpAuth({ client, store: createMemorySessionStore(),
    crypto: createSessionCrypto({ encryptionKey: randomBytes(32).toString("base64url") }),
    websiteAdminEmails: (process.env.ERP_WEBSITE_ADMIN_EMAILS || "").split(",") });
  const http = createSessionHttp(auth, process.env.ERP_LOCAL_ORIGIN || "http://127.0.0.1:4180");
  globalThis[key] = { auth, client, ...http };
  return globalThis[key];
}
