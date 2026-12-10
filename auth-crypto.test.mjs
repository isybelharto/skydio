import test from "node:test";
import assert from "node:assert/strict";

import {
  randomBytes,
  createHash
} from "node:crypto";

import {
  generateSessionId
} from "./lib/erp/auth/cookies.mjs";

import {
  hashSessionId,
  createSessionCrypto
} from "./lib/erp/auth/crypto.mjs";

const KEY = randomBytes(32).toString("base64url");
const SID = generateSessionId();
const HASH = hashSessionId(SID);
const OTHER_HASH = hashSessionId(generateSessionId());

const ACCESS = "synthetic.access.token";
const REFRESH = "synthetic-refresh-token";

const crypto = createSessionCrypto({
  encryptionKey: KEY
});

function encrypted() {
  return crypto.encrypt(ACCESS, HASH, "access");
}

function tamper(payload, index) {
  const parts = payload.split(".");
  const bytes = Buffer.from(parts[index], "base64url");

  bytes[0] ^= 1;

  parts[index] = bytes.toString("base64url");

  return parts.join(".");
}

function rejectDecrypt(
  payload,
  hash = HASH,
  purpose = "access"
) {
  assert.throws(
    () => crypto.decrypt(payload, hash, purpose),
    {
      message: "Session token decryption failed."
    }
  );
}

test("K01 Session hash format", () => {
  assert.match(HASH, /^[a-f0-9]{64}$/);
});

test("K02 Session hash deterministic", () => {
  assert.equal(hashSessionId(SID), HASH);
});

test("K03 SHA-256 algorithm verification", () => {
  const expected = createHash("sha256")
    .update(SID, "utf8")
    .digest("hex");

  assert.equal(HASH, expected);
});

test("K04 Different sessions produce different hashes", () => {
  assert.notEqual(HASH, OTHER_HASH);
});

test("K05 Invalid session identifiers rejected", () => {
  for (const value of [
    null, undefined, "", "invalid", 123
  ]) {
    assert.throws(() => hashSessionId(value));
  }
});

test("K06 Valid encryption key accepted", () => {
  assert.equal(typeof crypto.encrypt, "function");
  assert.equal(typeof crypto.decrypt, "function");
});

test("K07 Missing encryption key rejected", () => {
  assert.throws(() => createSessionCrypto());
});

test("K08 Incorrect key lengths rejected", () => {
  for (const length of [16, 24, 31, 33, 64]) {
    assert.throws(() =>
      createSessionCrypto({
        encryptionKey:
          randomBytes(length).toString("base64url")
      })
    );
  }
});

test("K09 Invalid key encoding rejected", () => {
  for (const key of [
    "", "invalid+key", "invalid/key", KEY + "="
  ]) {
    assert.throws(() =>
      createSessionCrypto({ encryptionKey: key })
    );
  }
});

test("K10 Access token round trip", () => {
  assert.equal(
    crypto.decrypt(encrypted(), HASH, "access"),
    ACCESS
  );
});

test("K11 Refresh token round trip", () => {
  const payload = crypto.encrypt(
    REFRESH, HASH, "refresh"
  );

  assert.equal(
    crypto.decrypt(payload, HASH, "refresh"),
    REFRESH
  );
});

test("K12 Unicode token round trip", () => {
  const value = "synthetic-token-\u00e9-\u2603";

  const payload = crypto.encrypt(
    value, HASH, "access"
  );

  assert.equal(
    crypto.decrypt(payload, HASH, "access"),
    value
  );
});

test("K13 Ciphertext differs from plaintext", () => {
  const payload = encrypted();

  assert.notEqual(payload, ACCESS);
  assert.equal(payload.includes(ACCESS), false);
});

test("K14 Encryption envelope format", () => {
  const parts = encrypted().split(".");

  assert.equal(parts.length, 4);
  assert.equal(parts[0], "v1");
});

test("K15 Initialization vector length", () => {
  const parts = encrypted().split(".");

  assert.equal(
    Buffer.from(parts[1], "base64url").length,
    12
  );
});

test("K16 Authentication tag length", () => {
  const parts = encrypted().split(".");

  assert.equal(
    Buffer.from(parts[2], "base64url").length,
    16
  );
});

test("K17 Randomized encryption sample", () => {
  const payloads = new Set();
  const ivs = new Set();

  for (let i = 0; i < 1000; i++) {
    const payload = encrypted();

    payloads.add(payload);
    ivs.add(payload.split(".")[1]);
  }

  assert.equal(payloads.size, 1000);
  assert.equal(ivs.size, 1000);
});

test("K18 Ciphertext tampering rejected", () => {
  rejectDecrypt(tamper(encrypted(), 3));
});

test("K19 Authentication tag tampering rejected", () => {
  rejectDecrypt(tamper(encrypted(), 2));
});

test("K20 Initialization vector tampering rejected", () => {
  rejectDecrypt(tamper(encrypted(), 1));
});

test("K21 Wrong encryption key rejected", () => {
  const otherCrypto = createSessionCrypto({
    encryptionKey:
      randomBytes(32).toString("base64url")
  });

  assert.throws(
    () => otherCrypto.decrypt(
      encrypted(), HASH, "access"
    ),
    {
      message: "Session token decryption failed."
    }
  );
});

test("K22 Cross-session substitution rejected", () => {
  rejectDecrypt(encrypted(), OTHER_HASH);
});

test("K23 Access token substitution rejected", () => {
  rejectDecrypt(encrypted(), HASH, "refresh");
});

test("K24 Refresh token substitution rejected", () => {
  const payload = crypto.encrypt(
    REFRESH, HASH, "refresh"
  );

  rejectDecrypt(payload, HASH, "access");
});

test("K25 Invalid encryption context rejected", () => {
  for (const hash of [
    null, "", "invalid", "A".repeat(64)
  ]) {
    assert.throws(() =>
      crypto.encrypt(ACCESS, hash, "access")
    );
  }
});

test("K26 Unsupported token purpose rejected", () => {
  assert.throws(() =>
    crypto.encrypt(ACCESS, HASH, "unknown")
  );

  rejectDecrypt(encrypted(), HASH, "unknown");
});

test("K27 Empty and invalid tokens rejected", () => {
  for (const token of [
    null, undefined, "", 123, {}, []
  ]) {
    assert.throws(() =>
      crypto.encrypt(token, HASH, "access")
    );
  }
});

test("K28 Maximum token size accepted", () => {
  const value = "A".repeat(16384);

  const payload = crypto.encrypt(
    value, HASH, "access"
  );

  assert.equal(
    crypto.decrypt(payload, HASH, "access"),
    value
  );
});

test("K29 Oversized tokens rejected", () => {
  assert.throws(() =>
    crypto.encrypt(
      "A".repeat(16385), HASH, "access"
    )
  );
});

test("K30 Malformed payload rejected", () => {
  for (const payload of [
    null, undefined, "", 123,
    "invalid", "v1.a.b", "v1.a.b.c.d"
  ]) {
    rejectDecrypt(payload);
  }
});

test("K31 Unsupported envelope version rejected", () => {
  rejectDecrypt(
    encrypted().replace(/^v1\./, "v2.")
  );
});

test("K32 Invalid envelope encoding rejected", () => {
  const parts = encrypted().split(".");

  parts[1] += "=";

  rejectDecrypt(parts.join("."));
});

test("K33 Oversized encrypted payload rejected", () => {
  rejectDecrypt("A".repeat(23001));
});

test("K34 Crypto interface immutable", () => {
  assert.equal(Object.isFrozen(crypto), true);

  assert.deepEqual(
    Object.keys(crypto).sort(),
    ["decrypt", "encrypt"]
  );
});

test("K35 Independent instances share valid key", () => {
  const second = createSessionCrypto({
    encryptionKey: KEY
  });

  assert.equal(
    second.decrypt(encrypted(), HASH, "access"),
    ACCESS
  );
});