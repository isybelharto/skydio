import assert from "node:assert/strict";
import test from "node:test";
import { readAdministration } from "./lib/erp/administration.mjs";

test("only superusers can fetch administration records", async () => {
  const client = { request() { assert.fail("Unexpected provider request"); } };
  for (const accountType of ["employee", "website_admin"]) {
    await assert.rejects(readAdministration(client, { user: { accountType } }), { status: 403 });
  }
});

test("administration uses the caller token and bounds grants to the CEO scope", async () => {
  const queries = [];
  const client = { async request(path, { token }) {
    assert.equal(token, "synthetic");
    queries.push(path);
    return path.includes("project_studio_documents") ? [{ payload: [{ id: "member", name: "Editor" }] }] : [{ id: 1 }];
  } };
  const session = { user: { id: "ceo", accountType: "super_admin" }, token: "synthetic" };
  assert.equal((await readAdministration(client, session)).names.get("member"), "Editor");
  assert.match(queries[0], /erp_module_grants.*manager_id=eq.ceo&order=id.desc&limit=100$/);
  assert.match(queries[1], /document=eq.team&owner_id=eq.ceo$/);
  await readAdministration(client, session, "member");
  assert.match(queries[2], /manager_id=eq.ceo&member_id=eq.member&order=id.desc&limit=100$/);
});
