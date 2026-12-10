import { AUTH_CONFIG } from "./config.mjs";

export class AuthServiceError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "AuthServiceError";
    this.status = status;
  }
}

export function createSupabaseAuthClient({
  projectUrl,
  publishableKey,
  teamOrigin = "http://127.0.0.1:4180",
  fetchImpl = globalThis.fetch
}) {
  const base = new URL(projectUrl);

  if (
    base.protocol !== "https:" ||
    base.username ||
    base.password ||
    base.pathname !== "/" ||
    base.search ||
    base.hash ||
    !publishableKey?.startsWith("sb_publishable_")
  ) {
    throw new Error("Invalid Supabase configuration.");
  }

  async function request(endpoint, {
    method = "GET",
    representation = false, merge = false, ignoreDuplicates = false, localTeamOrigin = false,
    token,
    body, stream, contentType, contentLength, rawResponse = false
  } = {}) {
    if (
      typeof endpoint !== "string" ||
      !/^\/(?:(?:auth|rest|functions)\/v1\/|storage\/v1\/object\/)/.test(endpoint) ||
      endpoint.includes("\\")
    ) {
      throw new Error("Invalid Supabase endpoint.");
    }

    const url = new URL(endpoint, base);
    const serviceUnavailableMessage = url.pathname.startsWith("/functions/v1/")
      ? "Penyimpanan file sedang tidak tersedia. Coba lagi."
      : "Authentication service unavailable.";

    if (url.origin !== base.origin) {
      throw new Error("Invalid Supabase origin.");
    }

    const headers = {
      apikey: publishableKey,
      Accept: "application/json"
    };

    if (representation) headers.Prefer = "return=representation";
    if (merge) headers.Prefer = "resolution=merge-duplicates";
    if (ignoreDuplicates) headers.Prefer = "resolution=ignore-duplicates";
    if (localTeamOrigin) headers.Origin = teamOrigin;
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
    }
    if (stream) {
      headers["Content-Type"] = contentType || "application/octet-stream";
      if (contentLength && /^\d+$/.test(contentLength)) headers["Content-Length"] = contentLength;
    }

    // For streamed downloads, time out waiting for headers without cutting off the file body.
    const downloadController = rawResponse && method === "GET" ? new AbortController() : null;
    const downloadTimeout = downloadController &&
      setTimeout(() => downloadController.abort(), AUTH_CONFIG.requestTimeoutMs);
    let response;

    try {
      response = await fetchImpl(url.toString(), {
        method,
        headers,
        body: stream || (body === undefined
          ? undefined
          : JSON.stringify(body)),
        ...(stream && { duplex: "half" }),
        cache: "no-store",
        redirect: "error",
        signal: downloadController?.signal ?? AbortSignal.timeout(
          stream ? 300000 : AUTH_CONFIG.requestTimeoutMs
        )
      });
    } catch {
      throw new AuthServiceError(
        503,
        serviceUnavailableMessage
      );
    } finally {
      clearTimeout(downloadTimeout);
    }

    if (!response.ok) {
      // Log only structural error metadata; never tokens, request bodies or provider detail values.
      const provider = await response.clone().json().catch(() => ({}));
      const code = String(provider.code || provider.error_code || "unknown");
      const safeCode = /^[A-Za-z0-9_]{1,40}$/.test(code) ? code : "unknown";
      const description = String(provider.message || provider.msg || "");
      const constraint = description.match(/constraint "([A-Za-z0-9_]+)"/)?.[1] || null;
      const column = description.match(/column "([A-Za-z0-9_]+)"/)?.[1] || null;
      console.warn("ERP_UPSTREAM_ERROR", JSON.stringify({endpoint:url.pathname,status:response.status,code:safeCode,constraint,column}));
      if (url.pathname.startsWith("/rest/v1/")) {
        const message = safeCode === "23514" ? "Data ditolak oleh aturan database. Admin sedang memeriksa validasi Task." :
          ["42703","PGRST204","PGRST202"].includes(safeCode) ? "Struktur data ERP belum sesuai. Hubungi admin untuk pembaruan." :
          safeCode === "23502" ? "Ada field wajib database yang belum terisi." :
          safeCode === "23503" ? "PIC atau data terkait sudah berubah. Muat ulang pilihan lalu coba lagi." : null;
        if (message) throw new AuthServiceError(response.status, message);
      }
      const messages = {
        400: "Invalid authentication request.",
        401: "Invalid credentials or session.",
        403: "Access denied.",
        404: "Data tidak ditemukan.",
        409: "Data berubah atau sudah tersedia.",
        413: "Berkas melebihi batas unggahan.",
        422: "Authentication request could not be processed.",
        429: "Too many attempts. Try again later."
      };

      throw new AuthServiceError(
        messages[response.status] ? response.status : 503,
        messages[response.status] ||
          serviceUnavailableMessage
      );
    }

    if (rawResponse) return response;
    if (response.status === 204) return null;

    try {
      const text = await response.text();
      return text ? JSON.parse(text) : null;
    } catch {
      throw new AuthServiceError(
        503,
        "Invalid authentication service response."
      );
    }
  }

  return Object.freeze({ request });
}
