import { supabaseAdmin } from "@/lib/supabase";
import { PageHeader } from "@/components/page-header";
import { BlockersTable } from "@/components/blockers-table";
import type { Blocker } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function BlockersPage() {
  const { data } = await supabaseAdmin.from("blockers").select("*").order("created_at", { ascending: false });
  const blockers = (data as Blocker[]) ?? [];
  const open = blockers.filter((b) => b.status === "Open").length;

  return (
    <div className="animate-fade-up">
      <PageHeader title="Blockers" subtitle={`${open} active · ${blockers.length} total. Resolve them as they clear.`} />
      <BlockersTable blockers={blockers} />
    </div>
  );
}
