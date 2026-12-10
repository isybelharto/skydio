"use client";

import { createContext, useEffect, useState } from "react";
import { AUTH_CONFIG } from "@/lib/erp/auth/config.mjs";
import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  Sidebar,
  SidebarProvider,
  SidebarInset,
  SidebarHeader,
  SidebarContent,
  SidebarFooter,
  SidebarSeparator,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarMenuSub,
  SidebarMenuSubItem,
  SidebarMenuSubButton,
  useSidebar,
} from "@/components/ui/sidebar";

import {
  LayoutDashboard,
  BriefcaseBusiness,
  Clapperboard,
  Wallet,
  Users,
  Megaphone,
  ChartNoAxesCombined,
  Globe,
  Cpu,
  Settings,
  UserCircle,
  Shield,
  KeyRound,
  History,
  ChevronRight,
  LogOut,
  Menu,
  Mail,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";

import {
  ERP_ROUTES,
  ERP_MODULES,
  ERP_SETTINGS,
  ERP_SUBMENUS,
} from "@/lib/erp/routes.mjs";

const ICONS = {
  BriefcaseBusiness,
  Clapperboard,
  Wallet,
  Users,
  Megaphone,
  ChartNoAxesCombined,
  Globe,
  Cpu,
};

const SETTING_ICONS = {
  users: Users,
  roles: Shield,
  permissions: KeyRound,
  audit: History,
};

const dashboard = {
  id: "dashboard",
  label: "Dashboard",
  path: ERP_ROUTES.dashboard,
  Icon: LayoutDashboard,
};

const profile = {
  id: "profile",
  label: "My Profile",
  path: ERP_ROUTES.profile,
  Icon: UserCircle,
};

const workspaceItems = [
  dashboard,
  ...ERP_MODULES.map(module => ({
    ...module,
    Icon: ICONS[module.icon],
  })),
  {id:"email",label:"Email",path:"/email",Icon:Mail},
];

const administrationItems = [
  {
    id: "settings",
    label: "Settings",
    path: ERP_ROUTES.settings,
    Icon: Settings,
  },
  ...ERP_SETTINGS.map(setting => ({
    ...setting,
    Icon: SETTING_ICONS[setting.id],
  })),
];

const allItems = [
  ...workspaceItems,
  ...administrationItems,
  profile,
];

function normalize(path) {
  return path.replace(/\/+$/, "") || "/";
}

function resolveCurrent(pathname) {
  const path = normalize(pathname);

  return [...allItems]
    .sort((a, b) => b.path.length - a.path.length)
    .find(item =>
      path === item.path ||
      path.startsWith(item.path + "/")
    );
}

function NavigationItem({ item, current }) {
  const { setOpenMobile } = useSidebar();
  const pathname = usePathname();
  const Icon = item.Icon;
  const active = current?.id === item.id;
  const currentPath = pathname?.replace(/\/$/,"");
  const scopeQuery = item.href?.match(/\?.*$/)?.[0] ?? "";
  const childLinks = (ERP_SUBMENUS[item.id]??[]).filter(link=>!link.workspaceOnly||!scopeQuery);

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        asChild
        isActive={active}
        tooltip={item.label}
      >
        <Link
          href={item.href || item.path}
          aria-label={item.label}
          aria-current={active && (!childLinks.length||currentPath===item.path) ? "page" : undefined}
          data-testid={"erp-nav-" + item.id}
          onClick={() => setOpenMobile(false)}
        >
          <Icon />
          <span>{item.label}</span>
        </Link>
      </SidebarMenuButton>
      {childLinks.length>0&&<SidebarMenuSub>{childLinks.map(({label,path})=><SidebarMenuSubItem key={path}>
        <SidebarMenuSubButton asChild isActive={currentPath===path}>
          <Link href={path+scopeQuery} aria-current={currentPath===path?"page":undefined}
            onClick={()=>setOpenMobile(false)}>{label}</Link>
        </SidebarMenuSubButton>
      </SidebarMenuSubItem>)}</SidebarMenuSub>}
    </SidebarMenuItem>
  );
}

function NavigationGroup({ label, items, current }) {
  return (
    <SidebarGroup>
      <SidebarGroupLabel>{label}</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {items.map(item => (
            <NavigationItem
              key={item.id}
              item={item}
              current={current}
            />
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

export const ProjectBreadcrumbContext = createContext(null);

function ErpBreadcrumb({ current, projectName }) {
  const isSetting = ERP_SETTINGS.some(
    item => item.id === current?.id
  );

  return (
    <nav
      aria-label="Breadcrumb"
      data-testid="erp-breadcrumb"
      className="flex min-w-0 items-center gap-2"
    >
      <Link
        href={ERP_ROUTES.dashboard}
        className="hidden shrink-0 text-[#526176] sm:inline"
      >
        Workspace
      </Link>

      <ChevronRight
        aria-hidden="true"
        className="hidden size-3 shrink-0 text-[#8795a7] sm:block"
      />

      {isSetting && (
        <>
          <Link
            href={ERP_ROUTES.settings}
            className="hidden shrink-0 text-[#526176] sm:inline"
          >
            Settings
          </Link>

          <ChevronRight
            aria-hidden="true"
            className="hidden size-3 shrink-0 text-[#8795a7] sm:block"
          />
        </>
      )}

      {projectName && <>
        <Link href={ERP_ROUTES.project} className="shrink-0 text-[#526176] hover:underline">
          {current.label}
        </Link>
        <ChevronRight aria-hidden="true" className="size-3 shrink-0 text-[#8795a7]" />
      </>}

      <span
        aria-current="page"
        data-testid="erp-current-page"
        className="truncate font-semibold text-[#17263b]"
        title={projectName || undefined}
      >
        {projectName || current?.label || "SKYDIO Workspace"}
      </span>
    </nav>
  );
}

function WorkspaceMenuButton() {
  const { isMobile, open, openMobile, toggleSidebar } = useSidebar();
  const expanded = isMobile ? openMobile : open;
  return <Button data-sidebar="trigger" type="button" variant="ghost" size="icon"
    aria-label={expanded ? "Tutup menu" : "Buka menu"} aria-expanded={expanded} onClick={toggleSidebar}>
    <Menu aria-hidden="true"/>
  </Button>;
}

function MobileWorkspaceClose() {
  const { isMobile, setOpenMobile } = useSidebar();
  if (!isMobile) return null;
  return <Button type="button" variant="ghost" size="icon" aria-label="Tutup menu" onClick={() => setOpenMobile(false)}>
    <X aria-hidden="true"/>
  </Button>;
}
export default function ErpShell({ children, trackUsage = false, isSuperuser, modules }) {
  const [projectName, setProjectName] = useState("");
  const [logoutError, setLogoutError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  async function logout() {
    setLoggingOut(true);
    setLogoutError("");
    try {
      const response = await fetch("/api/erp-auth/logout", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      if (!response.ok) throw new Error();
      window.location.replace("/login");
    } catch {
      setLogoutError("Logout gagal. Coba lagi.");
      setLoggingOut(false);
    }
  }
  useEffect(() => {
    if (!trackUsage) return;
    let busy = false, closed = false;
    async function beat() {
      if (busy || closed || document.visibilityState !== "visible") return;
      busy = true;
      try {
        const response = await fetch("/api/erp-auth/heartbeat", {
          method:"POST", headers:{"Content-Type":"application/json"}, body:"{}"
        });
        if (!closed && response.status === 401) window.location.replace("/login");
      } catch {
        // The next heartbeat retries after temporary network or provider errors.
      } finally { busy = false; }
    }
    const timer = window.setInterval(beat, AUTH_CONFIG.heartbeatIntervalMs);
    document.addEventListener("visibilitychange", beat);
    return () => {
      closed = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", beat);
    };
  }, [trackUsage]);
  const pathname = usePathname();
  const current = resolveCurrent(pathname || "/dashboard");
  const moduleLinks = new Map(modules.map(({ id, href }) => [id, href]));
  const visibleWorkspace = workspaceItems
    .filter(item => (isSuperuser&&["dashboard","email"].includes(item.id)) || moduleLinks.has(item.id))
    .map(item => ({ ...item, href: moduleLinks.get(item.id) }));

  return (
    <div className="erp-v2" data-testid="erp-shell">
      <a className="erp-skip-link sr-only" href="#erp-main">Skip to content</a>
      <SidebarProvider defaultOpen={true}>

        <Sidebar collapsible="offcanvas">

          <SidebarHeader>
            <div className="flex h-14 items-center justify-between px-2">
              <img src="/brand/skydio-logo.png" width="130" height="24" alt="SKYDIO" className="h-auto w-[130px]"/>
              <MobileWorkspaceClose />
            </div>
          </SidebarHeader>

          <SidebarSeparator />

          <SidebarContent>
            {visibleWorkspace.length > 0 && <NavigationGroup
              label="Workspace"
              items={visibleWorkspace}
              current={current}
            />}

            {isSuperuser && <NavigationGroup
              label="Administration"
              items={administrationItems}
              current={current}
            />}
          </SidebarContent>

          <SidebarSeparator />

          <SidebarFooter>
            <SidebarMenu>
              <NavigationItem
                item={profile}
                current={current}
              />
              <SidebarMenuItem>
                <SidebarMenuButton type="button" onClick={logout} disabled={loggingOut} aria-busy={loggingOut} tooltip="Keluar">
                  <LogOut aria-hidden="true" />
                  <span>{loggingOut ? "Keluar…" : "Keluar"}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
            {logoutError && <small className="px-2 text-destructive" role="alert">{logoutError}</small>}
          </SidebarFooter>

        </Sidebar>

        <SidebarInset className="min-w-0">

          <header
            data-testid="erp-header"
            className="erp-topbar sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[#e3e8ef] bg-white px-4"
          >
            <div className="flex min-w-0 items-center gap-3">
              <WorkspaceMenuButton />

              <span className="h-5 w-px shrink-0 bg-[#e3e8ef]" />

              <ErpBreadcrumb current={current} projectName={current?.id === "project" ? projectName : ""} />
            </div>

          </header>

          <div
            id="erp-main"
            tabIndex={-1}
            className="erp-v2-workspace p-4 md:p-6"
            data-testid="erp-workspace"
          >
            <ProjectBreadcrumbContext.Provider value={setProjectName}>
              {children}
            </ProjectBreadcrumbContext.Provider>
          </div>

        </SidebarInset>

      </SidebarProvider>
    </div>
  );
}
