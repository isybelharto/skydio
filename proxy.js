import { NextResponse } from "next/server";
import { PROJECT_LINK_HEADER, projectLinkQuery } from "./lib/erp/project-link.mjs";

export function proxy(request) {
  const headers = new Headers(request.headers);
  headers.set(PROJECT_LINK_HEADER, projectLinkQuery(request.nextUrl.searchParams));
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: "/project" };
