import test from "node:test";
import assert from "node:assert/strict";

import {
  createOriginPolicy
} from "./lib/erp/auth/origin.mjs";

const PROD = "https://erp.skydio.id";
const DEV = "http://127.0.0.1:4206";

const policy = createOriginPolicy();

function request({
  origin = PROD,
  method = "POST",
  contentType = "application/json",
  fetchSite = "same-origin",
  extra = {}
} = {}) {
  const headers = new Headers(extra);

  if (origin !== null) {
    headers.set("origin", origin);
  }

  if (contentType !== null) {
    headers.set("content-type", contentType);
  }

  if (fetchSite !== null) {
    headers.set("sec-fetch-site", fetchSite);
  }

  return { method, headers };
}

function denied(options, status = 403) {
  assert.throws(
    () => policy.assertMutationRequest(request(options)),
    error => error.status === status
  );
}

test("O01 Production origin configuration", () => {
  assert.equal(policy.trustedOrigin, PROD);
});

test("O02 Trusted production request", () => {
  assert.equal(
    policy.assertMutationRequest(request()),
    true
  );
});

test("O03 Legacy PM origin denied", () => {
  denied({ origin: "https://pm.skydio.id" });
});

test("O04 Legacy ADM origin denied", () => {
  denied({ origin: "https://adm.skydio.id" });
});

test("O05 Public website origin denied", () => {
  denied({ origin: "https://skydio.id" });
});

test("O06 External origin denied", () => {
  denied({ origin: "https://external.invalid" });
});

test("O07 Missing origin denied", () => {
  denied({ origin: null });
});

test("O08 Null origin denied", () => {
  denied({ origin: "null" });
});

test("O09 Insecure production HTTP denied", () => {
  denied({ origin: "http://erp.skydio.id" });
});

test("O10 Lookalike domain denied", () => {
  denied({
    origin: "https://erp.skydio.id.external.invalid"
  });
});

test("O11 Credential-based origin spoof denied", () => {
  denied({
    origin: "https://erp.skydio.id@external.invalid"
  });
});

test("O12 Unexpected port denied", () => {
  denied({
    origin: "https://erp.skydio.id:8443"
  });
});

test("O13 Origin containing path denied", () => {
  denied({ origin: PROD + "/login" });
});

test("O14 Multiple origins denied", () => {
  denied({
    origin: PROD + ", https://external.invalid"
  });
});

test("O15 Forged forwarded host ignored", () => {
  denied({
    origin: "https://external.invalid",
    extra: {
      host: "erp.skydio.id",
      "x-forwarded-host": "erp.skydio.id",
      "x-forwarded-proto": "https"
    }
  });
});

test("O16 Cross-site fetch denied", () => {
  denied({ fetchSite: "cross-site" });
});

test("O17 Same-site cross-origin fetch denied", () => {
  denied({ fetchSite: "same-site" });
});

test("O18 Fetch metadata none denied", () => {
  denied({ fetchSite: "none" });
});

test("O19 Missing fetch metadata allowed with valid origin", () => {
  assert.equal(
    policy.assertMutationRequest(
      request({ fetchSite: null })
    ),
    true
  );
});

test("O20 HTML form content type denied", () => {
  denied({
    contentType: "application/x-www-form-urlencoded"
  }, 415);
});

test("O21 Multipart content type denied", () => {
  denied({
    contentType: "multipart/form-data"
  }, 415);
});

test("O22 Plain text content type denied", () => {
  denied({ contentType: "text/plain" }, 415);
});

test("O23 Missing content type denied", () => {
  denied({ contentType: null }, 415);
});

test("O24 JSON charset accepted", () => {
  assert.equal(
    policy.assertMutationRequest(request({
      contentType: "application/json; charset=utf-8"
    })),
    true
  );
});

test("O25 Supported mutation methods", () => {
  for (const method of [
    "POST", "PUT", "PATCH", "DELETE"
  ]) {
    assert.equal(
      policy.assertMutationRequest(request({ method })),
      true
    );
  }
});

test("O26 Unsupported mutation methods denied", () => {
  for (const method of [
    "GET", "HEAD", "OPTIONS", "TRACE"
  ]) {
    denied({ method }, 405);
  }
});

test("O27 Explicit development origin accepted", () => {
  const local = createOriginPolicy({
    mode: "development",
    developmentOrigin: DEV
  });

  assert.equal(local.trustedOrigin, DEV);

  assert.equal(
    local.assertMutationRequest(request({
      origin: DEV
    })),
    true
  );
});

test("O28 Development port isolation", () => {
  const local = createOriginPolicy({
    mode: "development",
    developmentOrigin: DEV
  });

  assert.equal(
    local.isTrustedOrigin("http://127.0.0.1:4205"),
    false
  );

  assert.equal(local.isTrustedOrigin(PROD), false);
});

test("O29 Development origin denied in production", () => {
  denied({ origin: DEV });
});

test("O30 Missing development origin rejected", () => {
  assert.throws(() =>
    createOriginPolicy({ mode: "development" })
  );
});

test("O31 External development origin rejected", () => {
  assert.throws(() => createOriginPolicy({
    mode: "development",
    developmentOrigin: "https://external.invalid"
  }));
});

test("O32 Invalid authentication mode rejected", () => {
  assert.throws(() =>
    createOriginPolicy({ mode: "unknown" })
  );
});

test("O33 Origin policy immutable", () => {
  assert.equal(Object.isFrozen(policy), true);
});

test("O34 Invalid request headers denied", () => {
  assert.throws(
    () => policy.assertMutationRequest({
      method: "POST",
      headers: null
    }),
    error => error.status === 403
  );
});

test("O35 IPv6 loopback development accepted", () => {
  const local = createOriginPolicy({
    mode: "development",
    developmentOrigin: "http://[::1]:4206"
  });

  assert.equal(
    local.isTrustedOrigin("http://[::1]:4206"),
    true
  );
});