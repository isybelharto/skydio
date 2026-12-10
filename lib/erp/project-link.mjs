export const PROJECT_LINK_HEADER = "x-skydio-project-link";

export function projectLinkQuery(params) {
  const projects = params.getAll("project");
  if (projects.length !== 1 || !/^[\w-]{1,180}$/.test(projects[0])) return "";

  const query = new URLSearchParams({ project: projects[0] });
  const tab = params.get("tab");
  if (tab === "asset" || tab === "team") query.set("tab", tab);
  return "?" + query.toString();
}

export function projectLoginDestination(home, params) {
  const query = projectLinkQuery(params);
  return query && (home === "/dashboard" || home === "/project") ? "/project" + query : home;
}
