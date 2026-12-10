import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyMedia } from "@/components/ui/empty";

import {
  BriefcaseBusiness,
  Clapperboard,
  Wallet,
  Users,
  Megaphone,
  ChartNoAxesCombined,
  Globe,
  Cpu,
  ArrowUpRight,
  ChartNoAxesColumn,
  Clock,
} from "lucide-react";

import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
} from "@/components/ui/card";

import { ERP_MODULES } from "@/lib/erp/routes.mjs";
import SharedRecordEditor from "./SharedRecordEditor";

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

const KPI = [
  {
    id: "active-projects",
    label: "Active Projects",
    icon: Clapperboard,
  },
  {
    id: "total-revenue",
    label: "Total Revenue",
    icon: Wallet,
  },
  {
    id: "personnel",
    label: "Personnel",
    icon: Users,
  },
  {
    id: "sales-pipeline",
    label: "Sales Pipeline",
    icon: ChartNoAxesCombined,
  },
];

const MODULE_DESCRIPTIONS = {
  operations: "Business operations and management",
  project: "Projects and production management",
  finance: "Financial records and reporting",
  hr: "Personnel and workforce management",
  marketing: "Marketing activities and campaigns",
  sales: "Sales pipeline and commercial records",
  website: "Website and content management",
  technology: "Technology and infrastructure",
};

function Metric({ item }) {
  const Icon = item.icon;

  return (
    <div
      data-testid={`erp-kpi-${item.id}`}
      className="min-w-0 bg-card p-3 sm:p-4"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-muted-foreground">
          {item.label}
        </span>

        <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
          <Icon size={15} aria-hidden="true" />
        </span>
      </div>

      <div className="mt-2 text-xl font-semibold tabular-nums" aria-hidden="true">
        &mdash;
      </div>

      <p className="mt-1 text-xs text-muted-foreground">
        Data unavailable
      </p>
    </div>
  );
}

function EmptyPanel({
  title,
  icon: Icon,
  message,
  testId,
}) {
  return (
    <Card data-testid={testId} className="min-w-0 gap-4 py-5">
      <CardHeader className="px-5">
        <CardTitle role="heading" aria-level={2}>{title}</CardTitle>
      </CardHeader>

      <CardContent className="px-5">
        <Empty className="flex-row justify-start gap-3 bg-muted px-4 py-3 text-start md:p-3">
          <EmptyMedia className="mb-0 text-muted-foreground">
            <Icon size={18} aria-hidden="true" />
          </EmptyMedia>
          <EmptyDescription>{message}</EmptyDescription>
        </Empty>
      </CardContent>
    </Card>
  );
}

function ModuleShortcut({ item }) {
  const Icon = ICONS[item.icon];

  return (
    <Link
      href={item.path}
      data-testid={`erp-module-${item.id}`}
      className="block min-w-0 rounded-2xl"
    >
      <Card className="h-full gap-3 py-4 transition-colors hover:border-primary">
        <CardContent className="px-4">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
              <Icon size={19} aria-hidden="true" />
            </span>

            <h3 className="min-w-0 flex-1 text-sm font-semibold">
              {item.label}
            </h3>

            <ArrowUpRight
              size={15}
              className="shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
          </div>

          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            {MODULE_DESCRIPTIONS[item.id]}
          </p>
        </CardContent>
      </Card>
    </Link>
  );
}

export default function DashboardOverview({links,superuser,notes,canWrite}) {
  const allowed=new Map(links.map(({id,href})=>[id,href]));
  const modules=ERP_MODULES.filter(item=>allowed.has(item.id));
  return (
    <section
      data-testid="erp-dashboard-overview"
      aria-labelledby="erp-dashboard-title"
      className="flex w-full min-w-0 flex-col gap-6"
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1
          id="erp-dashboard-title"
          className="text-2xl font-semibold tracking-tight"
        >
          {superuser?"Company Overview":"Dashboard"}
        </h1>

        {allowed.has("project")&&<Button asChild>
          <Link href={allowed.get("project")}>Open Projects <ArrowUpRight aria-hidden="true" /></Link>
        </Button>}
      </header>

      {superuser&&<section
        aria-label="Business metrics"
        className="min-w-0"
      >
        <Card className="overflow-hidden py-0">
          <CardContent className="grid min-w-0 grid-cols-2 gap-px bg-border px-0 xl:grid-cols-4">
            {KPI.map(item => <Metric key={item.id} item={item} />)}
          </CardContent>
        </Card>
      </section>}

      {modules.length>0&&<section aria-labelledby="erp-business-modules">
        <h2
          id="erp-business-modules"
          className="text-lg font-semibold"
        >
          Business Modules
        </h2>

        <div className="mt-3 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {modules.map(item => (
            <ModuleShortcut key={item.id} item={{...item,path:allowed.get(item.id)}} />
          ))}
        </div>
      </section>}
      <section aria-labelledby="erp-dashboard-notes" className="rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="erp-dashboard-notes" className="text-base font-semibold">Catatan dashboard</h2>
          {notes&&canWrite&&<SharedRecordEditor module="dashboard"/>}
        </div>
        {notes===null?<p className="mt-3 text-muted-foreground">Catatan belum dapat dimuat.</p>:
          notes.length?<div className="mt-3 divide-y divide-border">
            {notes.map(note=><article className="py-3" key={note.id}>
              <div className="flex items-start justify-between gap-2">
                <h3 className="min-w-0 break-words font-semibold">{note.title}</h3>
                {canWrite&&<SharedRecordEditor module="dashboard" row={note}/>}
              </div>
              {note.notes&&<p className="mt-1 whitespace-pre-wrap break-words text-muted-foreground">{note.notes}</p>}
            </article>)}
          </div>:<p className="mt-3 text-muted-foreground">Belum ada catatan.</p>}
      </section>
      {superuser&&<section
        aria-label="Business performance and activity"
        className="grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-2"
      >
        <EmptyPanel title="Company Performance" icon={ChartNoAxesColumn}
          message="Performance data is unavailable" testId="erp-company-performance" />
        <EmptyPanel title="Recent Activity" icon={Clock}
          message="Activity data is unavailable" testId="erp-recent-activity" />
      </section>}
    </section>
  );
}
