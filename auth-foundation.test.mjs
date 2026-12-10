import test from "node:test";
import assert from "node:assert/strict";

import {
  AUTH_CONFIG,
  normalizeUsername
} from "./lib/erp/auth/config.mjs";

import {
  createSupabaseAuthClient,
  AuthServiceError
} from "./lib/erp/auth/supabase.mjs";

const settings = {
  projectUrl: "https://auth-test.invalid",
  publishableKey: "sb_publishable_test_only"
};

function client(fetchImpl) {
  return createSupabaseAuthClient({
    ...settings,
    fetchImpl
  });
}

test("A01 Username normalization", () => {
  assert.equal(
    normalizeUsername(" Bell "),
    "bell@skydio.id"
  );
});

test("A02 Full email normalization", () => {
  assert.equal(
    normalizeUsername("SKYADMIN@SKYDIO.ID"),
    "skyadmin@skydio.id"
  );
});

test("A03 Invalid username rejection", () => {
  for (const value of [
    null, undefined, 123, "", " ",
    "invalid@", "a b", "a@@b.com",
    "x".repeat(255)
  ]) {
    assert.equal(normalizeUsername(value), null);
  }
});

test("A04 Immutable configuration", () => {
  assert.equal(Object.isFrozen(AUTH_CONFIG), true);
  assert.equal(Object.isFrozen(AUTH_CONFIG.cookieNames), true);
});

test("A05 Authentication timing configuration", () => {
  assert.equal(AUTH_CONFIG.requestTimeoutMs, 8000);
  assert.equal(AUTH_CONFIG.refreshBeforeExpirySeconds, 60);
  assert.equal(AUTH_CONFIG.heartbeatIntervalMs, 30000);
});

test("A06 Reject insecure HTTP configuration", () => {
  assert.throws(() => createSupabaseAuthClient({
    ...settings,
    projectUrl: "http://auth-test.invalid"
  }));
});

test("A07 Reject invalid publishable key", () => {
  assert.throws(() => createSupabaseAuthClient({
    ...settings,
    publishableKey: "invalid-key"
  }));
});

test("A08 Reject invalid base URL", () => {
  for (const url of [
    "https://auth-test.invalid/path",
    "https://auth-test.invalid/?query=1",
    "https://auth-test.invalid/#fragment",
    "https://user:password@auth-test.invalid"
  ]) {
    assert.throws(() => createSupabaseAuthClient({
      ...settings,
      projectUrl: url
    }));
  }
});

test("A09 Reject external endpoints", async () => {
  const api = client(() => {
    throw new Error("Network must not be called");
  });

  for (const endpoint of [
    "https://external.invalid",
    "//external.invalid",
    "/invalid/path",
    "/auth/v1/\\external.invalid"
  ]) {
    await assert.rejects(
      api.request(endpoint),
      /Invalid Supabase endpoint/
    );
  }
});

test("A10 Successful JSON response", async () => {
  const api = client(async () =>
    Response.json({ verified: true })
  );

  assert.deepEqual(
    await api.request("/auth/v1/user"),
    { verified: true }
  );
});

test("A11 Authorization header forwarding", async () => {
  const api = client(async (url, options) => {
    assert.equal(
      options.headers.Authorization,
      "Bearer test-token"
    );

    assert.equal(
      options.headers.apikey,
      settings.publishableKey
    );

    return Response.json({ verified: true });
  });

  await api.request("/auth/v1/user", {
    token: "test-token"
  });
});

test("A12 POST request serialization", async () => {
  const api = client(async (url, options) => {
    assert.equal(options.method, "POST");

    assert.equal(
      options.headers["Content-Type"],
      "application/json"
    );

    assert.deepEqual(
      JSON.parse(options.body),
      { example: true }
    );

    return Response.json({ success: true });
  });

  await api.request("/auth/v1/token", {
    method: "POST",
    body: { example: true }
  });
});

test("A13 Cache and redirect protection", async () => {
  const api = client(async (url, options) => {
    assert.equal(options.cache, "no-store");
    assert.equal(options.redirect, "error");
    assert.ok(options.signal instanceof AbortSignal);

    return Response.json({});
  });

  await api.request("/auth/v1/user");
});

test("A14 Empty HTTP 204 response", async () => {
  const api = client(async () =>
    new Response(null, { status: 204 })
  );

  assert.equal(
    await api.request("/auth/v1/logout"),
    null
  );
});

for (const status of [400, 401, 403, 429, 500]) {
  test(`A15 HTTP ${status} error handling`, async () => {
    const api = client(async () =>
      new Response("Sensitive upstream details", {
        status
      })
    );

    await assert.rejects(
      api.request("/auth/v1/user"),
      error => {
        assert.ok(error instanceof AuthServiceError);

        assert.equal(
          error.status,
          status === 500 ? 503 : status
        );

        assert.ok(
          !error.message.includes("Sensitive upstream")
        );

        return true;
      }
    );
  });
}

test("A16 Network failure handling", async () => {
  const api = client(async () => {
    throw new Error("Private network details");
  });

  await assert.rejects(
    api.request("/auth/v1/user"),
    error =>
      error.status === 503 &&
      !error.message.includes("Private network")
  );
});

test("A17 Invalid JSON handling", async () => {
  const api = client(async () =>
    new Response("invalid-json", { status: 200 })
  );

  await assert.rejects(
    api.request("/auth/v1/user"),
    error => error.status === 503
  );
});

test("A18 Client interface immutability", () => {
  const api = client(async () => Response.json({}));
  assert.equal(Object.isFrozen(api), true);
});