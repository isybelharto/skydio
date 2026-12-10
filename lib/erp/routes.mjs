export const ERP_MODULES = Object.freeze([
  Object.freeze({
    id: 'operations',
    label: 'Operations',
    path: '/operations',
    icon: 'BriefcaseBusiness',
    permission: 'operations.view',
  }),
  Object.freeze({
    id: 'project',
    label: 'Project',
    path: '/project',
    icon: 'Clapperboard',
    permission: 'project.view',
  }),
  Object.freeze({
    id: 'finance',
    label: 'Finance',
    path: '/finance',
    icon: 'Wallet',
    permission: 'finance.view',
  }),
  Object.freeze({
    id: 'hr',
    label: 'Human Resources',
    path: '/hr',
    icon: 'Users',
    permission: 'hr.view',
  }),
  Object.freeze({
    id: 'marketing',
    label: 'Marketing',
    path: '/marketing',
    icon: 'Megaphone',
    permission: 'marketing.view',
  }),
  Object.freeze({
    id: 'sales',
    label: 'Sales',
    path: '/sales',
    icon: 'ChartNoAxesCombined',
    permission: 'sales.view',
  }),
  Object.freeze({
    id: 'website',
    label: 'Website',
    path: '/website',
    icon: 'Globe',
    permission: 'website.view',
  }),
  Object.freeze({
    id: 'technology',
    label: 'Technology',
    path: '/technology',
    icon: 'Cpu',
    permission: 'technology.view',
  }),
]);

export const ERP_ROUTES = Object.freeze({
  login: '/login',
  dashboard: '/dashboard',
  profile: '/profile',
  settings: '/settings',
  users: '/settings/users',
  roles: '/settings/roles',
  permissions: '/settings/permissions',
  audit: '/settings/audit',
  ...Object.fromEntries(
    ERP_MODULES.map(module => [module.id, module.path])
  ),
});

export const ERP_SETTINGS = Object.freeze([
  Object.freeze({
    id: 'users',
    label: 'User Management',
    path: ERP_ROUTES.users,
    permission: 'users.manage',
  }),
  Object.freeze({
    id: 'roles',
    label: 'Role Management',
    path: ERP_ROUTES.roles,
    permission: 'roles.manage',
  }),
  Object.freeze({
    id: 'permissions',
    label: 'Permissions',
    path: ERP_ROUTES.permissions,
    permission: 'permissions.manage',
  }),
  Object.freeze({
    id: 'audit',
    label: 'Audit History',
    path: ERP_ROUTES.audit,
    permission: 'audit.view',
  }),
]);

export const ERP_SUBMENUS = Object.freeze({
  operations: [
    { label: "Task", path: "/operations/task", workspaceOnly: true },
    { label: "Report", path: "/operations/report" }
  ],
  marketing: [
    { label: "Contact", path: "/marketing/contact" },
    { label: "Customer", path: "/marketing/customer" },
    { label: "Content", path: "/marketing/content" }
  ],
  hr: [{ label: "Pengajuan Cash Advance", path: "/hr/cash-advance" }]
});

export function getModuleById(id) {
  return ERP_MODULES.find(module => module.id === id) ?? null;
}

export function getModuleByPath(pathname) {
  if (typeof pathname !== 'string') return null;

  const normalized = pathname.replace(/\/+$/, '') || '/';

  return ERP_MODULES.find(module =>
    normalized === module.path ||
    normalized.startsWith(`${module.path}/`)
  ) ?? null;
}

export function isErpModule(id) {
  return getModuleById(id) !== null;
}
