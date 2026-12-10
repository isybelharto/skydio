export const SESSION_STORE_METHODS = Object.freeze([
  "create",
  "find",
  "update",
  "revoke",
  "revokeUser",
  "purgeExpired"
]);

export class SessionStoreError extends Error {
  constructor(code, message) {
    super(message);

    this.name = "SessionStoreError";
    this.code = code;
  }
}

export function assertSessionHash(value) {
  if (
    typeof value !== "string" ||
    !/^[a-f0-9]{64}$/.test(value)
  ) {
    throw new SessionStoreError(
      "INVALID_SESSION_HASH",
      "Invalid session hash."
    );
  }

  return value;
}

export function assertRevision(value) {
  if (
    !Number.isSafeInteger(value) ||
    value < 1
  ) {
    throw new SessionStoreError(
      "INVALID_REVISION",
      "Invalid session revision."
    );
  }

  return value;
}

export function assertUserId(value) {
  if (
    typeof value !== "string" ||
    !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value)
  ) {
    throw new SessionStoreError(
      "INVALID_USER_ID",
      "Invalid session user identifier."
    );
  }

  return value.toLowerCase();
}

export function assertTimestamp(value) {
  if (
    !Number.isSafeInteger(value) ||
    value < 0 ||
    value > 8640000000000000
  ) {
    throw new SessionStoreError(
      "INVALID_TIMESTAMP",
      "Invalid session timestamp."
    );
  }

  return value;
}

export function assertSessionStore(adapter) {
  if (
    !adapter ||
    typeof adapter !== "object"
  ) {
    throw new SessionStoreError(
      "INVALID_ADAPTER",
      "Session storage adapter is required."
    );
  }

  for (const method of SESSION_STORE_METHODS) {
    if (typeof adapter[method] !== "function") {
      throw new SessionStoreError(
        "INVALID_ADAPTER",
        `Missing session storage method: ${method}.`
      );
    }
  }

  return adapter;
}

/**
 * Session storage adapter contract.
 *
 * All storage methods must return promises.
 *
 * create(record):
 *   Inserts a new session.
 *   Rejects duplicate session hashes.
 *   Returns the stored record.
 *
 * find(sessionHash):
 *   Returns a stored record or null.
 *   Does not modify session activity.
 *
 * update(sessionHash, expectedRevision, patch, now):
 *   Performs an atomic compare-and-swap update.
 *   Rejects revoked or expired sessions.
 *   Rejects revision conflicts.
 *   Increments the revision on success.
 *   Cannot change immutable session fields.
 *
 * revoke(sessionHash, now):
 *   Atomically invalidates a session.
 *   Must be idempotent.
 *   Must prevent subsequent session updates.
 *
 * revokeUser(userId, now):
 *   Atomically revokes existing sessions for a user.
 *   Returns the number of affected sessions.
 *
 * purgeExpired(now):
 *   Removes expired sessions.
 *   Returns the number of removed sessions.
 *
 * Security requirements:
 *   Never persist raw session identifiers.
 *   Never persist plaintext authentication tokens.
 *   Never return mutable internal storage references.
 *   Never log credentials or session secrets.
 *   Never allow revoked sessions to become active again.
 *
 * Timestamp representation:
 *   Integer Unix epoch milliseconds.
 *
 * Revision representation:
 *   Positive safe integer.
 *
 * Persistent adapters must convert database
 * timestamps and bigint revisions safely.
 */