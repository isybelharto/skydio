export const administrationLimit = 100;

export async function readAdministration(client, session, memberId) {
  if (session.user.accountType !== "super_admin") {
    throw Object.assign(new Error("Akses administrasi ditolak."), { status: 403 });
  }

  const owner = encodeURIComponent(session.user.id);
  const request = path => client.request("/rest/v1/" + path, { token: session.token });
  const memberFilter = memberId ? "&member_id=eq." + encodeURIComponent(memberId) : "";
  const grantsPath = "erp_module_grants?select=id,member_id,module,project_id,project_label,project_role,can_edit,expires_on&manager_id=eq." +
    owner + memberFilter + "&order=id.desc&limit=" + administrationLimit;
  const [rows, team] = await Promise.all([
    request(grantsPath),
    request("project_studio_documents?select=payload&document=eq.team&owner_id=eq." + owner)
  ]);
  if (memberId) {
    for (let count = rows.length; count === administrationLimit;) {
      const page = await request(grantsPath + "&offset=" + rows.length);
      rows.push(...page);
      count = page.length;
    }
  }
  return { rows, names: new Map((team[0]?.payload || []).map(member => [member.id, member.name])) };
}
