import { SESSION_POLICY } from "./cookies.mjs";
import {
  assertRevision, assertSessionHash, assertTimestamp, assertUserId, SessionStoreError
} from "./session-store.mjs";

const tokenFields = ["encryptedAccessToken", "encryptedRefreshToken"];
const createFields = ["sessionHash", "userId", "createdAt", "expiresAt", ...tokenFields];
const idleMs = SESSION_POLICY.idleTimeoutSeconds * 1000;

function fail(code) {
  throw new SessionStoreError(code, code.replaceAll("_", " ").toLowerCase());
}

function checkFields(value, allowed) {
  if (!value || Object.getPrototypeOf(value) !== Object.prototype ||
      Reflect.ownKeys(value).some(key => !allowed.includes(key))) {
    fail("INVALID_FIELDS");
  }
}

// The crypto service verifies authenticity when decrypting. Storage accepts its v1 envelope only.
function encrypted(value) {
  if (typeof value !== "string" || value.length > 21900 ||
      !/^v1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]+$/.test(value)) {
    fail("INVALID_TOKEN_ENVELOPE");
  }
  return value;
}

function expired(record, now) {
  return now >= record.expiresAt || now - record.lastSeenAt >= idleMs;
}

// Records consist entirely of scalar values. Each adapter owns an independent map.
export function createMemorySessionStore() {
  return createSessionStore(new Map());
}

export function createSessionStore(records, transaction = operation => operation()) {

  function revokeRecord(record, now) {
    if (record.revokedAt !== null) return false;
    record.revokedAt = now;
    record.revision = assertRevision(record.revision + 1);
    records.set(record.sessionHash, record);
    return true;
  }

  const operations = {
    create(input) {
      checkFields(input, createFields);
      const sessionHash = assertSessionHash(input.sessionHash);
      const createdAt = assertTimestamp(input.createdAt);
      const expiresAt = assertTimestamp(input.expiresAt);
      if (expiresAt <= createdAt || expiresAt - createdAt > SESSION_POLICY.maxAgeSeconds * 1000) {
        fail("INVALID_LIFETIME");
      }
      const record = {
        sessionHash, userId: assertUserId(input.userId), createdAt, expiresAt,
        lastSeenAt: createdAt, revision: 1, revokedAt: null,
        encryptedAccessToken: encrypted(input.encryptedAccessToken),
        encryptedRefreshToken: encrypted(input.encryptedRefreshToken)
      };
      if (records.has(sessionHash)) fail("DUPLICATE_SESSION");
      records.set(sessionHash, record);
      return { ...record };
    },

    find(hash) {
      const record = records.get(assertSessionHash(hash));
      return record ? { ...record } : null;
    },

    update(hash, expectedRevision, patch, now) {
      const record = records.get(assertSessionHash(hash));
      assertRevision(expectedRevision);
      assertTimestamp(now);
      if (!record) fail("SESSION_NOT_FOUND");
      if (record.revokedAt !== null) fail("SESSION_REVOKED");
      if (expired(record, now)) fail("SESSION_EXPIRED");
      if (now < record.lastSeenAt) fail("INVALID_TIMESTAMP");
      if (record.revision !== expectedRevision) fail("REVISION_CONFLICT");
      checkFields(patch, tokenFields);
      // No await between the revision check and replacement. An empty patch records activity.
      const next = { ...record, lastSeenAt: now, revision: assertRevision(record.revision + 1) };
      for (const key of Object.keys(patch)) next[key] = encrypted(patch[key]);
      records.set(hash, next);
      return { ...next };
    },

    revoke(hash, now) {
      const record = records.get(assertSessionHash(hash));
      assertTimestamp(now);
      return record ? revokeRecord(record, now) : false;
    },

    revokeUser(id, now) {
      const userId = assertUserId(id);
      assertTimestamp(now);
      let count = 0;
      for (const record of records.values()) {
        if (record.userId === userId && revokeRecord(record, now)) count++;
      }
      return count;
    },

    purgeExpired(now) {
      assertTimestamp(now);
      let count = 0;
      for (const [hash, record] of records) {
        if (expired(record, now)) {
          records.delete(hash);
          count++;
        }
      }
      return count;
    }
  };
  return Object.freeze(Object.fromEntries(Object.entries(operations).map(([name, operation]) =>
    [name, async (...args) => transaction(() => operation(...args))])));
}