import { cn } from "@/lib/utils";

const STATUS_STYLES: Record<string, string> = {
  Open: "bg-slate-100 text-slate-700 ring-slate-200",
  "In Progress": "bg-blue-50 text-blue-700 ring-blue-200",
  Blocked: "bg-amber-50 text-amber-800 ring-amber-300",
  Completed: "bg-emerald-50 text-emerald-700 ring-emerald-300",
  Cancelled: "bg-slate-100 text-slate-400 ring-slate-200 line-through",
  Resolved: "bg-emerald-50 text-emerald-700 ring-emerald-300",
};

const PRIORITY_STYLES: Record<string, string> = {
  High: "bg-red-50 text-red-700 ring-red-200",
  Medium: "bg-orange-50 text-orange-700 ring-orange-200",
  Low: "bg-slate-100 text-slate-600 ring-slate-200",
};

export function Badge({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset", className)}>
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  return <Badge className={STATUS_STYLES[status] ?? STATUS_STYLES.Open}>{status}</Badge>;
}

export function PriorityBadge({ priority }: { priority: string }) {
  return <Badge className={PRIORITY_STYLES[priority] ?? PRIORITY_STYLES.Medium}>{priority}</Badge>;
}

export function SeverityBadge({ severity }: { severity: string }) {
  return <Badge className={PRIORITY_STYLES[severity] ?? PRIORITY_STYLES.Medium}>{severity}</Badge>;
}

export function OverdueBadge() {
  return <Badge className="bg-red-600 text-white ring-red-600">Overdue</Badge>;
}

export function CategoryBadge({ category }: { category: string }) {
  return <Badge className="bg-muted text-muted-foreground ring-border">{category}</Badge>;
}
