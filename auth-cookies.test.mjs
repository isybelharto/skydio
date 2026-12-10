import test from "node:test";
import assert from "node:assert/strict";

import {
  SESSION_POLICY,
  generateSessionId,
  isValidSessionId,
  createCookiePolicy
} from "./lib/erp/auth/cookies.mjs";

const production = createCookiePolicy();

const development = createCookiePolicy({
  mode: "development"
});

const SID = generateSessionId();

function store(values = {}) {
  return {
    get(name) {
      return Object.hasOwn(values, name)
        ? { name, value: values[name] }
        : undefined;
    }
  };
}

test("C01 Maximum session duration", () => {
  assert.equal(SESSION_POLICY.maxAgeSeconds, 43200);
});

test("C02 Idle timeout configuration", () => {
  assert.equal(SESSION_POLICY.idleTimeoutSeconds, 1800);
});

test("C03 Session identifier size", () => {
  assert.equal(SESSION_POLICY.sessionIdBytes, 32);
});

test("C04 Session policy immutable", () => {
  assert.equal(Object.isFrozen(SESSION_POLICY), true);
});

test("C05 Generated identifier format", () => {
  assert.match(SID, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(isValidSessionId(SID), true);
});

test("C06 Generated identifier byte length", () => {
  assert.equal(Buffer.from(SID, "base64url").length, 32);
});

test("C07 Session identifier uniqueness sample", () => {
  const identifiers = new Set();

  for (let i = 0; i < 10000; i++) {
    const id = generateSessionId();

    assert.equal(isValidSessionId(id), true);

    identifiers.add(id);
  }

  assert.equal(identifiers.size, 10000);
});

test("C08 Invalid identifier types rejected", () => {
  for (const value of [
    null, undefined, 123, {}, [], true
  ]) {
    assert.equal(isValidSessionId(value), false);
  }
});

test("C09 Invalid identifier lengths rejected", () => {
  for (const length of [0, 1, 32, 42, 44, 100]) {
    assert.equal(
      isValidSessionId("A".repeat(length)),
      false
    );
  }
});

test("C10 Invalid identifier characters rejected", () => {
  for (const character of ["+", "/", "=", ";", " "]) {
    const value = "A".repeat(42) + character;

    assert.equal(isValidSessionId(value), false);
  }
});

test("C11 Noncanonical Base64URL rejected", () => {
  assert.equal(
    isValidSessionId("A".repeat(42) + "B"),
    false
  );
});

test("C12 Production cookie name", () => {
  assert.equal(
    production.name,
    "__Host-skydio_erp_session"
  );
});

test("C13 Development cookie name", () => {
  assert.equal(
    development.name,
    "skydio_erp_session_dev"
  );
});

test("C14 Production HttpOnly enabled", () => {
  assert.equal(
    production.issue(SID).options.httpOnly,
    true
  );
});

test("C15 Production Secure enabled", () => {
  assert.equal(
    production.issue(SID).options.secure,
    true
  );
});

test("C16 SameSite Strict enabled", () => {
  assert.equal(
    production.issue(SID).options.sameSite,
    "strict"
  );
});

test("C17 Root cookie path", () => {
  assert.equal(
    production.issue(SID).options.path,
    "/"
  );
});

test("C18 Host-only cookie configuration", () => {
  assert.equal(
    Object.hasOwn(
      production.issue(SID).options,
      "domain"
    ),
    false
  );
});

test("C19 Default cookie expiration", () => {
  assert.equal(
    production.issue(SID).options.maxAge,
    43200
  );
});

test("C20 Shorter cookie duration accepted", () => {
  assert.equal(
    production.issue(SID, 300).options.maxAge,
    300
  );
});

test("C21 Invalid cookie duration rejected", () => {
  for (const value of [
    0, -1, 43201, 1.5, Infinity, NaN, "300"
  ]) {
    assert.throws(() =>
      production.issue(SID, value)
    );
  }
});

test("C22 Invalid session issuance rejected", () => {
  assert.throws(() =>
    production.issue("invalid-session")
  );
});

test("C23 Cookie contains opaque identifier only", () => {
  const cookie = production.issue(SID);

  assert.equal(cookie.value, SID);

  assert.deepEqual(
    Object.keys(cookie).sort(),
    ["name", "options", "value"]
  );
});

test("C24 Cookie configuration immutable", () => {
  const cookie = production.issue(SID);

  assert.equal(Object.isFrozen(cookie), true);
  assert.equal(Object.isFrozen(cookie.options), true);
  assert.equal(Object.isFrozen(production), true);
});

test("C25 Production cookie removal", () => {
  const cookie = production.clear();

  assert.equal(cookie.name, production.name);
  assert.equal(cookie.value, "");
  assert.equal(cookie.options.maxAge, 0);
  assert.equal(cookie.options.secure, true);
  assert.equal(cookie.options.httpOnly, true);
  assert.equal(cookie.options.sameSite, "strict");
  assert.equal(cookie.options.path, "/");
});

test("C26 Development cookie removal", () => {
  const cookie = development.clear();

  assert.equal(cookie.name, development.name);
  assert.equal(cookie.value, "");
  assert.equal(cookie.options.maxAge, 0);
  assert.equal(cookie.options.secure, false);
});

test("C27 Valid production cookie read", () => {
  assert.equal(
    production.read(store({
      [production.name]: SID
    })),
    SID
  );
});

test("C28 Missing cookie rejected", () => {
  assert.equal(production.read(store()), null);
});

test("C29 Invalid cookie rejected", () => {
  assert.equal(
    production.read(store({
      [production.name]: "invalid-session"
    })),
    null
  );
});

test("C30 Invalid cookie store rejected", () => {
  for (const value of [null, undefined, {}, 123]) {
    assert.equal(production.read(value), null);
  }
});

test("C31 Development cookie ignored by production", () => {
  assert.equal(
    production.read(store({
      [development.name]: SID
    })),
    null
  );
});

test("C32 Production cookie ignored by development", () => {
  assert.equal(
    development.read(store({
      [production.name]: SID
    })),
    null
  );
});

test("C33 Development cookie security attributes", () => {
  const cookie = development.issue(SID);

  assert.equal(cookie.options.secure, false);
  assert.equal(cookie.options.httpOnly, true);
  assert.equal(cookie.options.sameSite, "strict");
  assert.equal(cookie.options.path, "/");
  assert.equal(
    Object.hasOwn(cookie.options, "domain"),
    false
  );
});

test("C34 Invalid cookie mode rejected", () => {
  assert.throws(() =>
    createCookiePolicy({ mode: "unknown" })
  );
});

test("C35 Default mode is secure production", () => {
  const cookie = createCookiePolicy().issue(SID);

  assert.equal(cookie.options.secure, true);
  assert.equal(
    cookie.name,
    "__Host-skydio_erp_session"
  );
});