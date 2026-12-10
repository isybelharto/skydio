import { createCookiePolicy } from "./cookies.mjs";
import { createOriginPolicy } from "./origin.mjs";
import { AuthServiceError } from "./supabase.mjs";

export function createSessionHttp(auth, developmentOrigin, mode = "development") {
  const cookies = createCookiePolicy({ mode });
  const origins = createOriginPolicy({ mode, developmentOrigin });
  function response(body, status, cookie) {
    const headers = { "Cache-Control": "private, no-store" };
    if (cookie) headers["Set-Cookie"] = cookie.name + "=" + cookie.value +
      "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" + cookie.options.maxAge +
      (cookie.options.secure ? "; Secure" : "");
    return Response.json(body, { status, headers });
  }
  async function handle(request, action) {
    try {
      const url = new URL(request.url);
      const raw = (request.headers.get("cookie") || "").split(";").map(s => s.trim())
        .find(s => s.startsWith(cookies.name + "="))?.slice(cookies.name.length + 1);
      if (action === "access" && request.method === "GET") {
        const session = await auth.authenticate(raw);
        const operation = url.searchParams.get("action") ?? "view";
        if (!["view", "edit"].includes(operation)) throw new AuthServiceError(400, "Tindakan tidak valid.");
        await auth.authorize(session, url.searchParams.get("module"), url.searchParams.get("project"), operation === "edit");
        return response({ allowed: true }, 200);
      }
      if (request.method !== "POST" || !["login","logout","heartbeat","profile"].includes(action)) return response({}, 405);
      origins.assertMutationRequest(request);
      if (action === "heartbeat") {
        await auth.heartbeat(raw);
        return new Response(null, { status: 204, headers: { "Cache-Control": "private, no-store" } });
      }
      if (action === "logout") {
        await auth.logout(raw);
        return response({ ok: true }, 200, cookies.clear());
      }
      let body;
      try { body = await request.json(); } catch { throw new AuthServiceError(400, "JSON tidak valid."); }
      if (action === "profile") {
        const result = await auth.changeProfile(raw, body);
        return response(result, 200, body.operation === "password" ? cookies.clear() : undefined);
      }
      const session = await auth.login(body?.username, body?.password);
      await auth.logout(raw);
      const home = { super_admin: "/dashboard", website_admin: "/website", employee: "/project" };
      const links = session.user.accountType==="employee"?
        await auth.authenticate(session.id).then(active=>auth.navigation(active)).catch(()=>[]):[];
      const destination=links.find(link=>link.id==="dashboard")?.href??home[session.user.accountType];
      return response({ home: destination }, 200, cookies.issue(session.id));
    } catch (error) {
      if (error instanceof AuthServiceError) return response({ error: error.message }, error.status);
      return response({ error: "Layanan sesi belum tersedia." }, 503);
    }
  }
  return { handle, cookies, origins };
}
