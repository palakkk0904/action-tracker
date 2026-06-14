import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  let q = supabaseAdmin.from("meetings").select("*").order("meeting_date", { ascending: false });

  const type = p.get("type");
  const search = p.get("search");
  const from = p.get("from");
  const to = p.get("to");

  if (type && type !== "all") q = q.eq("meeting_type", type);
  if (from) q = q.gte("meeting_date", from);
  if (to) q = q.lte("meeting_date", to);
  if (search) q = q.ilike("title", `%${search}%`);

  const { data, error } = await q;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}
