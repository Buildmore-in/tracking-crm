import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/admin";
import { isFirebaseAdminConfigured } from "@/lib/firebase/admin";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    service: "buildmore-behaviour-crm",
    timestamp: new Date().toISOString(),
    supabaseConfigured: isSupabaseConfigured(),
    firebaseConfigured: isFirebaseAdminConfigured(),
  });
}
