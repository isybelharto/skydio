import { randomBytes } from "node:crypto";

export const SESSION_POLICY = Object.freeze({
  maxAgeSeconds: 12 * 60 * 60,
  idleTimeoutSeconds: 30 * 60,
  sessionIdBytes: 32
});

export function generateSessionId() {
  return randomBytes(
    SESSION_POLICY.sessionIdBytes
  ).toString("base64url");
}

export function isValidSessionId(value) {
  if (
    typeof value !== "string" ||
    !/^[A-Za-z0-9_-]{43}$/.test(value)
  ) {
    return false;
  }

  const decoded = Buffer.from(value, "base64url");

  return (
    decoded.length === SESSION_POLICY.sessionIdBytes &&
    decoded.toString("base64url") === value
  );
}

export function createCookiePolicy({
  mode = "production"
} = {}) {
  if (!["production", "development"].includes(mode)) {
    throw new Error("Invalid cookie policy mode.");
  }

  const secure = mode === "production";

  const name = secure
    ? "__Host-skydio_erp_session"
    : "skydio_erp_session_dev";

  function options(maxAge) {
    return Object.freeze({
      httpOnly: true,
      secure,
      sameSite: "strict",
      path: "/",
      maxAge
    });
  }

  function issue(sessionId, maxAge = SESSION_POLICY.maxAgeSeconds) {
    if (!isValidSessionId(sessionId)) {
      throw new Error("Invalid session identifier.");
    }

    if (
      !Number.isSafeInteger(maxAge) ||
      maxAge <= 0 ||
      maxAge > SESSION_POLICY.maxAgeSeconds
    ) {
      throw new Error("Invalid session cookie duration.");
    }

    return Object.freeze({
      name,
      value: sessionId,
      options: options(maxAge)
    });
  }

  function clear() {
    return Object.freeze({
      name,
      value: "",
      options: options(0)
    });
  }

  function read(cookieStore) {
    if (typeof cookieStore?.get !== "function") {
      return null;
    }

    const value = cookieStore.get(name)?.value;

    return isValidSessionId(value) ? value : null;
  }

  return Object.freeze({
    name,
    secure,
    issue,
    clear,
    read
  });
}