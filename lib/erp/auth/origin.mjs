import { AUTH_CONFIG } from "./config.mjs";
import { AuthServiceError } from "./supabase.mjs";

function validOrigin(value) {
  if (typeof value !== "string" || !value) {
    return null;
  }

  try {
    const url = new URL(value);

    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.origin !== value
    ) {
      return null;
    }

    return url;
  } catch {
    return null;
  }
}

export function createOriginPolicy({
  mode = "production",
  developmentOrigin
} = {}) {
  let trustedOrigin;

  if (mode === "production") {
    trustedOrigin = AUTH_CONFIG.productionOrigin;
  } else if (mode === "development") {
    const url = validOrigin(developmentOrigin);

    if (
      !url ||
      !["localhost", "127.0.0.1", "[::1]"]
        .includes(url.hostname)
    ) {
      throw new Error(
        "Invalid development authentication origin."
      );
    }

    trustedOrigin = url.origin;
  } else {
    throw new Error("Invalid authentication mode.");
  }

  function isTrustedOrigin(origin) {
    return (
      validOrigin(origin) !== null &&
      origin === trustedOrigin
    );
  }

  function assertMutationRequest(request, { upload = false } = {}) {
    const method = request?.method;
    const headers = request?.headers;

    if (
      !["POST", "PUT", "PATCH", "DELETE"].includes(method)
    ) {
      throw new AuthServiceError(
        405,
        "Method not allowed."
      );
    }

    if (
      typeof headers?.get !== "function" ||
      !isTrustedOrigin(headers.get("origin"))
    ) {
      throw new AuthServiceError(
        403,
        "Request origin is not allowed."
      );
    }

    const fetchSite = headers.get("sec-fetch-site");

    if (fetchSite !== null && fetchSite !== "same-origin") {
      throw new AuthServiceError(
        403,
        "Cross-origin request denied."
      );
    }

    const contentType = (headers.get("content-type") || "").split(";")[0].trim().toLowerCase();

    if (
      upload ? !/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(contentType) : contentType !== "application/json"
    ) {
      throw new AuthServiceError(
        415,
        upload ? "Valid file content type required." : "JSON content type required."
      );
    }

    return true;
  }

  return Object.freeze({
    trustedOrigin,
    isTrustedOrigin,
    assertMutationRequest
  });
}
