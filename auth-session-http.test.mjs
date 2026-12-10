import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { randomBytes, randomUUID } from "node:crypto";
import { createSessionHttp } from "./lib/erp/auth/http.mjs";
import { createErpAuth } from "./lib/erp/auth/service.mjs";
import { createMemorySessionStore } from "./lib/erp/auth/memory-session-store.mjs";
import { createSessionCrypto } from "./lib/erp/auth/crypto.mjs";
import { AuthServiceError } from "./lib/erp/auth/supabase.mjs";
import { ERP_MODULES } from "./lib/erp/routes.mjs";

async function fixture(t, trackTeamSessions = false) {
  const events = [], profileWrites = [];
  let now = Date.now(), http;
  const users = new Map();
  const grants = [{ module: "marketing", project_id: "project-a", can_edit: false }];
  const client = { async request(path, { token, body, method }) {
    if (path.endsWith("grant_type=password")) {
      if (body.password !== "local-test") throw new AuthServiceError(401, "Invalid credentials.");
      const access = "local." + randomUUID() + ".test";
      users.set(access, { id: randomUUID(), email: body.email, email_confirmed_at: "test",
        app_metadata: { pm_team_member: true } });
      return { access_token: access, refresh_token: randomUUID() };
    }
    const user = users.get(token);
    if (!user) throw new AuthServiceError(401, "Invalid session.");
    if (path === "/functions/v1/pm-team") { events.push(body.action); return {active:true}; }
    if (path === "/auth/v1/user") {
      if (method === "PUT") {
        if (body.password && body.current_password !== "local-test") throw new AuthServiceError(422, "Wrong password");
        profileWrites.push(body);
        if (body.data) user.user_metadata = { ...user.user_metadata, ...body.data };
      }
      return user;
    }
    if (path.startsWith("/rest/v1/erp_ceo?")) return [{ user_id: user.id }];
    if (path.startsWith("/rest/v1/pm_team_accounts?")) return [{ user_id: user.id,
      starts_at: new Date(now-1000).toISOString(), expires_at: new Date(now+10000).toISOString() }];
    if (path.startsWith("/rest/v1/erp_module_grants?")) return grants;
    throw Error("Unexpected provider request");
  }};
  const auth = createErpAuth({ client, store: createMemorySessionStore(),
    crypto: createSessionCrypto({ encryptionKey: randomBytes(32).toString("base64url") }),
    now: () => now, trackTeamSessions, websiteAdminEmails: ["skyadmin@skydio.id"] });
  const server = createServer(async (req, res) => {
    const parts = [];
    for await (const chunk of req) parts.push(chunk);
    const request = new Request(origin + req.url, { method: req.method, headers: req.headers,
      body: parts.length ? Buffer.concat(parts) : undefined });
    const response = await http.handle(request, new URL(request.url).pathname.split("/").pop());
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(await response.text());
  });
  await new Promise((resolve, reject) => server.once("error", reject).listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = "http://127.0.0.1:" + server.address().port;
  http = createSessionHttp(auth, origin);
  const post = (path, body, cookie = "", site = origin) => fetch(origin + "/api/erp-auth/" + path, {
    method: "POST", headers: { "Content-Type": "application/json", origin: site, cookie },
    body: JSON.stringify(body)
  });
  async function login(username) {
    const response = await post("login", { username, password: "local-test" });
    assert.equal(response.status, 200);
    const cookie = response.headers.get("set-cookie");
    assert.match(cookie, /HttpOnly; SameSite=Strict/);
    assert.deepEqual(Object.keys(await response.json()), ["home"]);
    return cookie.split(";")[0];
  }
  return { post, login, grants, events, auth, profileWrites, advance: ms => { now += ms; },
    access: (cookie, query) => fetch(origin + "/api/erp-auth/access?" + query, { headers: { cookie } }) };
}

test("My Profile accepts only self-service fields and checks the current password before ending the session", async t => {
  const f = await fixture(t);
  const cookie = await f.login("employee");
  const appearance = { operation:"appearance", displayName:" Editor ", avatar:null, email:"another@skydio.id", app_metadata:{admin:true} };
  assert.equal((await f.post("profile", appearance)).status,401);
  assert.equal((await f.post("profile", appearance, cookie, "http://localhost")).status,403);
  const saved = await f.post("profile", appearance, cookie);
  assert.deepEqual(await saved.json(), {displayName:"Editor",avatar:""});
  assert.deepEqual(f.profileWrites[0], {data:{erp_display_name:"Editor",pm_avatar:null}});
  const password = {operation:"password",currentPassword:"wrong",password:"new-local-password"};
  assert.equal((await f.post("profile", password, cookie)).status,400);
  const changed = await f.post("profile",{...password,currentPassword:"local-test"},cookie);
  assert.equal(changed.status,200);
  assert.match(changed.headers.get("set-cookie"),/Max-Age=0/);
  assert.equal((await f.post("profile",appearance,cookie)).status,401);
  assert.deepEqual(f.profileWrites[1],{current_password:"local-test",password:"new-local-password"});
});

test("Sidebar navigation uses current grants and preserves project scope", async t => {
  const f = await fixture(t);
  const cookie = await f.login("employee");
  const session = await f.auth.authenticate(cookie.slice(cookie.indexOf("=") + 1));
  f.grants.push({ module: "project", project_id: "project-b" }, { module: "hr", project_id: "" });
  assert.deepEqual(await f.auth.navigation(session), [
    { id: "project", href: "/project" },
    { id: "hr", href: "/hr" },
    { id: "marketing", href: "/marketing?project=project-a" }
  ]);
  f.grants.length = 0;
  assert.deepEqual(await f.auth.navigation(session), []);
  assert.deepEqual(await f.auth.navigation({ user: { accountType: "website_admin" } }), [{ id: "website", href: "/website" }]);
});

test("HTTP login, all eight CEO modules and logout revoke the presented cookie", async t => {
  const f = await fixture(t);
  assert.equal((await f.access("", "module=finance")).status, 401);
  assert.equal((await f.post("login", {username:"bell",password:"wrong"})).status, 401);
  const cookie = await f.login("bell");
  for (const m of ERP_MODULES) assert.equal((await f.access(cookie, "module="+m.id)).status, 200);
  assert.equal((await f.access(cookie, "module=unknown")).status, 403);
  assert.equal((await f.post("logout", {}, cookie, "http://localhost")).status, 403);
  const logout = await f.post("logout", {}, cookie);
  assert.match(logout.headers.get("set-cookie"), /Max-Age=0/);
  assert.equal((await f.access(cookie, "module=project")).status, 401);
});

test("HTTP employee grants separate projects, module-wide reads and edit rights", async t => {
  const f = await fixture(t), cookie = await f.login("employee");
  for (const query of ["module=marketing", "module=finance&project=project-a",
    "module=marketing&project=project-b","module=marketing&project=project-a&action=edit"]) {
    assert.equal((await f.access(cookie, query)).status, 403);
  }
  assert.equal((await f.access(cookie, "module=marketing&project=project-a")).status, 200);
  f.grants[0].can_edit = true;
  assert.equal((await f.access(cookie, "module=marketing&project=project-a&action=edit")).status, 200);
  f.grants.length = 0;
  assert.equal((await f.access(cookie, "module=marketing&project=project-a")).status, 403);
});

test("HTTP Website admin stays scoped to Website and idle expiry ends access", async t => {
  const f = await fixture(t), cookie = await f.login("skyadmin");
  assert.equal((await f.access(cookie, "module=website")).status, 200);
  assert.equal((await f.access(cookie, "module=project")).status, 403);
  f.advance(30 * 60 * 1000);
  assert.equal((await f.access(cookie, "module=website")).status, 401);
});

test("employee HTTP login, heartbeat and logout write one usage stream", async t => {
  const f=await fixture(t,true), cookie=await f.login("employee");
  assert.equal((await f.post("heartbeat",{},cookie,"http://localhost")).status,403);
  assert.equal((await f.post("heartbeat",{},cookie)).status,204);
  assert.equal((await f.post("logout",{},cookie)).status,200);
  assert.equal((await f.post("heartbeat",{},cookie)).status,401);
  assert.deepEqual(f.events,["open","beat","close"]);
  const ceo=await f.login("bell");
  assert.equal((await f.post("heartbeat",{},ceo)).status,204);
  assert.equal((await f.post("logout",{},ceo)).status,200);
  assert.deepEqual(f.events,["open","beat","close"]);
});
