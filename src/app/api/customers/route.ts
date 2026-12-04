import { NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/security/auth";
import { createSupabaseAdminClient, isSupabaseConfigured } from "@/lib/supabase/admin";

export async function GET() {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isSupabaseConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const supabase = createSupabaseAdminClient();
  const [{ data: customers }, { data: orders }] = await Promise.all([
    supabase
      .from("visitor_profiles")
      .select("*")
      .not("firebase_uid", "is", null)
      .order("last_seen_at", { ascending: false })
      .limit(100),
    supabase.from("orders").select("*").order("confirmed_at", { ascending: false }).limit(100),
  ]);

  return NextResponse.json({
    customers: customers ?? [],
    orders: orders ?? [],
  });
}
