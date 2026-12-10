import test from "node:test";
import assert from "node:assert/strict";

import {
  createIdentityService
} from "./lib/erp/auth/identity.mjs";

import {
  AuthServiceError
} from "./lib/erp/auth/supabase.mjs";

const ID = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const TOKEN = "test.header.signature";
const NOW = Date.parse("2026-11-30T12:00:00Z");

const baseUser = {
  id: ID,
  email: "employee@skydio.id",
  email_confirmed_at: "2026-11-27T00:00:00Z",
  is_anonymous: false,
  app_metadata: { pm_team_member: true }
};

const activeContract = {
  user_id: ID,
  starts_at: "2026-11-27T00:00:00Z",
  expires_at: "2027-02-27T00:00:00Z"
};

function setup({
  user = baseUser,
  ceo = [],
  contracts = [activeContract],
  allowlist = ["skyadmin@skydio.id"],
  upstreamError = null
} = {}) {
  const calls = [];

  const client = {
    async request(endpoint, options) {
      calls.push(endpoint);

      assert.equal(options.token, TOKEN);

      if (upstreamError) throw upstreamError;

      if (endpoint === "/auth/v1/user") {
        return user;
      }

      if (endpoint.startsWith("/rest/v1/erp_ceo?")) {
        return ceo;
      }

      if (endpoint.startsWith("/rest/v1/pm_team_accounts?")) {
        return contracts;
      }

      throw new Error("Unexpected endpoint");
    }
  };

  return {
    calls,
    service: createIdentityService({
      client,
      websiteAdminEmails: allowlist,
      now: () => NOW
    })
  };
}

async function denied(options, status = 403) {
  const { service } = setup(options);

  await assert.rejects(
    service.verify(TOKEN),
    error => error.status === status
  );
}

test("I01 Super Admin verified", async () => {
  const { service } = setup({
    user: { ...baseUser, email: "bell@skydio.id" },
    ceo: [{ user_id: ID }]
  });

  const identity = await service.verify(TOKEN);

  assert.equal(identity.accountType, "super_admin");
  assert.equal(identity.member, false);
});

test("I02 Super Admin without CEO record denied", async () => {
  await denied({
    user: { ...baseUser, email: "bell@skydio.id" }
  });
});

test("I03 Super Admin mismatched CEO record denied", async () => {
  await denied({
    user: { ...baseUser, email: "bell@skydio.id" },
    ceo: [{ user_id: OTHER }]
  });
});

test("I04 Duplicate CEO records denied", async () => {
  await denied({
    user: { ...baseUser, email: "bell@skydio.id" },
    ceo: [{ user_id: ID }, { user_id: ID }]
  });
});

test("I05 Website Admin verified", async () => {
  const { service, calls } = setup({
    user: { ...baseUser, email: "skyadmin@skydio.id" }
  });

  const identity = await service.verify(TOKEN);

  assert.equal(identity.accountType, "website_admin");
  assert.equal(identity.member, false);
  assert.equal(calls.length, 1);
});

test("I06 Website Admin outside allowlist denied", async () => {
  await denied({
    user: { ...baseUser, email: "skyadmin@skydio.id" },
    allowlist: []
  });
});

test("I07 Website allowlist normalization", async () => {
  const { service } = setup({
    user: { ...baseUser, email: "SKYADMIN@SKYDIO.ID" },
    allowlist: [" SKYADMIN@SKYDIO.ID "]
  });

  assert.equal(
    (await service.verify(TOKEN)).accountType,
    "website_admin"
  );
});

test("I08 Active employee verified", async () => {
  const { service } = setup();
  const identity = await service.verify(TOKEN);

  assert.equal(identity.accountType, "employee");
  assert.equal(identity.member, true);
  assert.equal(identity.id, ID);
});

test("I09 Employee without contract denied", async () => {
  await denied({ contracts: [] });
});

test("I10 Expired contract denied", async () => {
  await denied({
    contracts: [{
      ...activeContract,
      expires_at: "2026-11-29T00:00:00Z"
    }]
  });
});

test("I11 Future contract denied", async () => {
  await denied({
    contracts: [{
      ...activeContract,
      starts_at: "2026-12-01T00:00:00Z"
    }]
  });
});

test("I12 Contract belonging to another user denied", async () => {
  await denied({
    contracts: [{
      ...activeContract,
      user_id: OTHER
    }]
  });
});

test("I13 Invalid contract dates denied", async () => {
  await denied({
    contracts: [{
      ...activeContract,
      expires_at: "invalid-date"
    }]
  });
});

test("I14 Contract expiry boundary denied", async () => {
  await denied({
    contracts: [{
      ...activeContract,
      expires_at: new Date(NOW).toISOString()
    }]
  });
});

test("I15 Unknown account denied", async () => {
  await denied({
    user: { ...baseUser, app_metadata: {} }
  });
});

test("I16 Anonymous identity denied", async () => {
  await denied({
    user: { ...baseUser, is_anonymous: true }
  });
});

test("I17 Unconfirmed email denied", async () => {
  await denied({
    user: { ...baseUser, email_confirmed_at: null }
  });
});

test("I18 Invalid user ID denied", async () => {
  await denied({
    user: { ...baseUser, id: "invalid-id" }
  });
});

test("I19 Missing identity denied", async () => {
  await denied({ user: null });
});

test("I20 Invalid token rejected before network call", async () => {
  const { service, calls } = setup();

  for (const token of [null, "", "invalid", "a.b"]) {
    await assert.rejects(
      service.verify(token),
      error => error.status === 401
    );
  }

  assert.equal(calls.length, 0);
});

test("I21 Upstream authentication failure propagated", async () => {
  await denied({
    upstreamError: new AuthServiceError(
      401, "Invalid session"
    )
  }, 401);
});

test("I22 Upstream unavailable fails closed", async () => {
  await denied({
    upstreamError: new AuthServiceError(
      503, "Service unavailable"
    )
  }, 503);
});

test("I23 Identity does not expose tokens or metadata", async () => {
  const { service } = setup({
    user: {
      ...baseUser,
      access_token: "private-test-token",
      refresh_token: "private-test-refresh",
      user_metadata: { private: true }
    }
  });

  const identity = await service.verify(TOKEN);

  assert.deepEqual(
    Object.keys(identity).sort(),
    ["id", "email", "username", "accountType", "member"].sort()
  );

  assert.equal(Object.isFrozen(identity), true);
});

test("I24 Identity service requires valid client", () => {
  assert.throws(() =>
    createIdentityService({ client: null })
  );
});

test("I25 User metadata cannot grant employee access", async () => {
  await denied({
    user: {
      ...baseUser,
      app_metadata: {},
      user_metadata: { pm_team_member: true }
    }
  });
});