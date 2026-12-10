import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID, randomBytes } from "node:crypto";
import { createSqliteSessionStore } from "./lib/erp/auth/sqlite-session-store.mjs";
import { createSessionCrypto, hashSessionId } from "./lib/erp/auth/crypto.mjs";
import { generateSessionId } from "./lib/erp/auth/cookies.mjs";
import { createSessionHttp } from "./lib/erp/auth/http.mjs";

test("SQLite retains encrypted sessions and revocation across reopen, and rejects stale writes", async () => {
  const directory = await mkdtemp(join(tmpdir(), "skydio-session-"));
  const path = join(directory, "sessions.db");
  const hash = hashSessionId(generateSessionId());
  const crypto = createSessionCrypto({ encryptionKey: randomBytes(32).toString("base64url") });
  let store = createSqliteSessionStore(path);
  try {
    await store.create({sessionHash: hash, userId: randomUUID(), createdAt: 1000, expiresAt: 3000,
      encryptedAccessToken: crypto.encrypt("local-access", hash, "access"),
      encryptedRefreshToken: crypto.encrypt("local-refresh", hash, "refresh")});
    store.close();
    store = createSqliteSessionStore(path);
    const row = await store.find(hash);
    assert.equal(crypto.decrypt(row.encryptedAccessToken, hash, "access"), "local-access");
    const concurrent = createSqliteSessionStore(path);
    try {
      await concurrent.update(hash, 1, {}, 1100);
      await assert.rejects(store.update(hash, 1, {}, 1200), {code:"REVISION_CONFLICT"});
      await concurrent.revoke(hash, 1300);
    } finally { concurrent.close(); }
    store.close();
    store = createSqliteSessionStore(path);
    await assert.rejects(store.update(hash, 3, {}, 1400), {code:"SESSION_REVOKED"});
    assert.equal(await store.purgeExpired(3000), 1);
    assert.equal(await store.find(hash), null);
  } finally {
    store.close();
    await rm(directory, {recursive:true,force:true});
  }
});

test("production auth issues and clears host-only Secure cookies and enforces the ERP origin", async () => {
  const id = generateSessionId();
  const auth = { login: async () => ({id,user:{accountType:"super_admin"}}), logout:async()=>{} };
  const http = createSessionHttp(auth, undefined, "production");
  const send = (action,origin) => http.handle(new Request("https://erp.skydio.id/api/erp-auth/"+action,{
    method:"POST",headers:{origin,"content-type":"application/json"},body:"{}"
  }),action);
  assert.equal((await send("login","https://pm.skydio.id")).status,403);
  const login=await send("login","https://erp.skydio.id");
  assert.deepEqual(await login.json(),{home:"/dashboard"});
  assert.match(login.headers.get("set-cookie"),/^__Host-skydio_erp_session=.*; Path=\/; HttpOnly; SameSite=Strict; Max-Age=43200; Secure$/);
  assert.match((await send("logout","https://erp.skydio.id")).headers.get("set-cookie"),/Max-Age=0; Secure$/);
});
