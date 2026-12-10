import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { generateSessionId, SESSION_POLICY } from "./lib/erp/auth/cookies.mjs";
import { createSessionCrypto, hashSessionId } from "./lib/erp/auth/crypto.mjs";
import { assertSessionStore } from "./lib/erp/auth/session-store.mjs";
import { createMemorySessionStore } from "./lib/erp/auth/memory-session-store.mjs";

const crypto = createSessionCrypto({ encryptionKey: randomBytes(32).toString("base64url") });
function input(userId = randomUUID()) {
  const sessionHash = hashSessionId(generateSessionId());
  return {
    sessionHash, userId, createdAt: 1000, expiresAt: 3601000,
    encryptedAccessToken: crypto.encrypt("test-access", sessionHash, "access"),
    encryptedRefreshToken: crypto.encrypt("test-refresh", sessionHash, "refresh")
  };
}

test("instances satisfy the contract and isolate state; reads and writes return snapshots", async () => {
  const store = assertSessionStore(createMemorySessionStore());
  const row = input();
  const created = await store.create(row);
  row.userId = randomUUID();
  created.revision = 500;
  const read = await store.find(row.sessionHash);
  assert.notEqual(read.userId, row.userId);
  assert.equal(read.revision, 1);
  read.lastSeenAt++;
  assert.equal((await store.find(row.sessionHash)).lastSeenAt, row.createdAt);
  assert.equal(await createMemorySessionStore().find(row.sessionHash), null);
  await assert.rejects(store.create(row), { code: "DUPLICATE_SESSION" });
});

test("concurrent updates accept exactly one revision and support token rotation", async () => {
  const store = createMemorySessionStore(), row = input(), hash = row.sessionHash;
  await store.create(row);
  const patch = { encryptedAccessToken: crypto.encrypt("rotated", hash, "access") };
  const results = await Promise.allSettled([store.update(hash, 1, patch, 1200), store.update(hash, 1, patch, 1200)]);
  assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
  assert.equal(results.find(r => r.status === "rejected").reason.code, "REVISION_CONFLICT");
  results.find(r => r.status === "fulfilled").value.revision = 90;
  const next = await store.find(hash);
  assert.equal(next.revision, 2);
  assert.equal(next.lastSeenAt, 1200);
  assert.equal(crypto.decrypt(next.encryptedAccessToken, hash, "access"), "rotated");
});

test("failed writes preserve state and reject raw identifiers, plaintext and immutable fields", async () => {
  const store = createMemorySessionStore(), row = input(), hash = row.sessionHash;
  await assert.rejects(store.create({ ...row, sessionHash: generateSessionId() }), { code: "INVALID_SESSION_HASH" });
  await assert.rejects(store.create({ ...row, accessToken: "plaintext" }), { code: "INVALID_FIELDS" });
  await assert.rejects(store.create({ ...row, encryptedRefreshToken: "plaintext" }), { code: "INVALID_TOKEN_ENVELOPE" });
  const initial = await store.create(row);
  for (const key of ["sessionHash","userId","createdAt","expiresAt","lastSeenAt","revokedAt","revision"]) {
    await assert.rejects(store.update(hash, 1, { [key]: null }, 1100), { code: "INVALID_FIELDS" });
  }
  await assert.rejects(store.update(hash, 1, { encryptedAccessToken: row.encryptedAccessToken, encryptedRefreshToken: "plaintext" }, 1100));
  await assert.rejects(store.update(hash, 1, {}, 999), { code: "INVALID_TIMESTAMP" });
  assert.deepEqual(await store.find(hash), initial);
});

test("absolute expiration applies at its exact boundary", async () => {
  const store = createMemorySessionStore(), row = { ...input(), expiresAt: 2000 };
  await store.create(row);
  await store.update(row.sessionHash, 1, {}, 1999);
  await assert.rejects(store.update(row.sessionHash, 2, {}, 2000), { code: "SESSION_EXPIRED" });
  assert.equal(await store.purgeExpired(2000), 1);
  assert.equal(await store.find(row.sessionHash), null);
});

test("idle timeout uses last accepted activity; purge keeps newer sessions", async () => {
  const store = createMemorySessionStore(), first = input(), second = input();
  await store.create(first);
  await store.create(second);
  const cutoff = first.createdAt + SESSION_POLICY.idleTimeoutSeconds * 1000;
  await store.update(second.sessionHash, 1, {}, cutoff - 1);
  assert.equal(await store.purgeExpired(cutoff - 1), 0);
  await assert.rejects(store.update(first.sessionHash, 1, {}, cutoff), { code: "SESSION_EXPIRED" });
  assert.equal(await store.purgeExpired(cutoff), 1);
  assert.equal((await store.find(second.sessionHash)).revision, 2);
  assert.equal(await store.purgeExpired(cutoff), 0);
});

test("revocation is idempotent and user revocation stays within its scope", async () => {
  const store = createMemorySessionStore(), first = input(), second = input(first.userId), other = input();
  await Promise.all([first, second, other].map(row => store.create(row)));
  assert.equal(await store.revoke(first.sessionHash, 1400), true);
  assert.equal(await store.revoke(first.sessionHash, 1500), false);
  assert.equal(await store.revokeUser(first.userId.toUpperCase(), 1600), 1);
  assert.equal(await store.revokeUser(first.userId, 1700), 0);
  const revoked = await store.find(first.sessionHash);
  assert.equal(revoked.revokedAt, 1400);
  assert.equal(revoked.revision, 2);
  await assert.rejects(store.update(second.sessionHash, 2, {}, 1800), { code: "SESSION_REVOKED" });
  assert.equal((await store.update(other.sessionHash, 1, {}, 1800)).revision, 2);
});
