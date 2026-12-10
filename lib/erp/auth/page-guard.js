import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect, notFound } from "next/navigation";
import { erpRuntime } from "./runtime.mjs";
import { getModuleByPath } from "../routes.mjs";
import { PROJECT_LINK_HEADER, projectLinkQuery } from "../project-link.mjs";

export const requireSession = cache(async () => {
  const jar = await cookies();
  try {
    const runtime = erpRuntime();
    return await runtime.auth.authenticate(runtime.cookies.read(jar));
  } catch (error) {
    if (error.status === 401 || error.status === 403) {
      const query = projectLinkQuery(new URLSearchParams((await headers()).get(PROJECT_LINK_HEADER)));
      if (query) redirect("/login" + query);
    }
    redirect("/login");
  }
});

export const getErpNavigation = cache(async () => {
  const session = await requireSession();
  return erpRuntime().auth.navigation(session);
});

export async function requirePage(path, project) {
  const session = await requireSession();
  if (path === "/profile") return;
  const module = getModuleByPath(path);
  const moduleId = module?.id ?? (path === "/dashboard" ? "dashboard" : null);
  if (!moduleId) {
    if (session.user.accountType !== "super_admin") notFound();
    return;
  }
  if (project != null && (typeof project !== "string" || !project)) notFound();
  try {
    await erpRuntime().auth.authorize(session, moduleId, project ?? null);
  } catch (error) {
    if (error.status === 403) notFound();
    throw error;
  }
}
