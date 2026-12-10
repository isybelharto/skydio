import { isAbsolute } from "node:path";
import { localRuntime } from "./local-runtime.mjs";
import { createSessionCrypto } from "./crypto.mjs";
import { createSqliteSessionStore } from "./sqlite-session-store.mjs";
import { createSupabaseAuthClient, AuthServiceError } from "./supabase.mjs";
import { createErpAuth } from "./service.mjs";
import { createSessionHttp } from "./http.mjs";

export function erpRuntime() {
  if (process.env.NODE_ENV === "development") return localRuntime();
  const key = Symbol.for("skydio.erp.production.runtime");
  if (globalThis[key]) return globalThis[key];

  const path = process.env.ERP_SESSION_DB;
  if (process.env.SKYDIO_ERP_ENABLED !== "1" || !path || !isAbsolute(path)) {
    throw new AuthServiceError(503, "Penyimpanan sesi ERP belum dikonfigurasi.");
  }
  const crypto = createSessionCrypto({ encryptionKey: process.env.ERP_SESSION_KEY });
  const client = createSupabaseAuthClient({
    projectUrl: "https://evlhqairoqlqfzimupgy.supabase.co",
    publishableKey: process.env.SKYDIO_SUPABASE_PUBLISHABLE_KEY,
    teamOrigin: "https://pm.skydio.id"
  });
  const auth = createErpAuth({
    client, crypto, trackTeamSessions: true, store: createSqliteSessionStore(path),
    websiteAdminEmails: (process.env.ERP_WEBSITE_ADMIN_EMAILS || "").split(",")
  });
  globalThis[key] = { auth, client, ...createSessionHttp(auth, undefined, "production") };
  return globalThis[key];
}
