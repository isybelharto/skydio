import {
  randomBytes,
  createHash,
  createCipheriv,
  createDecipheriv
} from "node:crypto";

import {
  isValidSessionId
} from "./cookies.mjs";

const ALGORITHM = "aes-256-gcm";
const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;

function decode(value) {
  if (
    typeof value !== "string" ||
    !/^[A-Za-z0-9_-]+$/.test(value)
  ) {
    throw new Error("Invalid encoded value.");
  }

  const buffer = Buffer.from(value, "base64url");

  if (buffer.toString("base64url") !== value) {
    throw new Error("Invalid encoded value.");
  }

  return buffer;
}

export function hashSessionId(sessionId) {
  if (!isValidSessionId(sessionId)) {
    throw new Error("Invalid session identifier.");
  }

  return createHash("sha256")
    .update(sessionId, "utf8")
    .digest("hex");
}

export function createSessionCrypto({
  encryptionKey
} = {}) {
  const key = decode(encryptionKey);

  if (key.length !== KEY_BYTES) {
    throw new Error("Invalid session encryption key.");
  }

  function context(sessionHash, purpose) {
    if (
      typeof sessionHash !== "string" ||
      !/^[a-f0-9]{64}$/.test(sessionHash) ||
      !["access", "refresh"].includes(purpose)
    ) {
      throw new Error("Invalid encryption context.");
    }

    return Buffer.from(
      `skydio-erp:v1:${sessionHash}:${purpose}`,
      "utf8"
    );
  }

  function encrypt(token, sessionHash, purpose) {
    if (
      typeof token !== "string" ||
      !token ||
      Buffer.byteLength(token, "utf8") > 16384
    ) {
      throw new Error("Invalid session token.");
    }

    const aad = context(sessionHash, purpose);
    const iv = randomBytes(IV_BYTES);

    const cipher = createCipheriv(
      ALGORITHM,
      key,
      iv,
      { authTagLength: TAG_BYTES }
    );

    cipher.setAAD(aad);

    const ciphertext = Buffer.concat([
      cipher.update(token, "utf8"),
      cipher.final()
    ]);

    const tag = cipher.getAuthTag();

    return [
      "v1",
      iv.toString("base64url"),
      tag.toString("base64url"),
      ciphertext.toString("base64url")
    ].join(".");
  }

  function decrypt(payload, sessionHash, purpose) {
    try {
      if (
        typeof payload !== "string" ||
        payload.length > 23000
      ) {
        throw new Error();
      }

      const parts = payload.split(".");

      if (parts.length !== 4 || parts[0] !== "v1") {
        throw new Error();
      }

      const iv = decode(parts[1]);
      const tag = decode(parts[2]);
      const ciphertext = decode(parts[3]);

      if (
        iv.length !== IV_BYTES ||
        tag.length !== TAG_BYTES ||
        ciphertext.length > 16384
      ) {
        throw new Error();
      }

      const decipher = createDecipheriv(
        ALGORITHM,
        key,
        iv,
        { authTagLength: TAG_BYTES }
      );

      decipher.setAAD(
        context(sessionHash, purpose)
      );

      decipher.setAuthTag(tag);

      return Buffer.concat([
        decipher.update(ciphertext),
        decipher.final()
      ]).toString("utf8");
    } catch {
      throw new Error(
        "Session token decryption failed."
      );
    }
  }

  return Object.freeze({
    encrypt,
    decrypt
  });
}