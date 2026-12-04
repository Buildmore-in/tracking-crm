import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient, isSupabaseConfigured } from "@/lib/supabase/admin";

export interface AdminUser {
  id: string;
  email: string;
  role: string;
}

export type AdminAuthState =
  | { status: "unauthenticated" }
  | { status: "not_admin"; email: string }
  | { status: "authorized"; admin: AdminUser };

export async function getAdminAuthState(): Promise<AdminAuthState> {
  if (!isSupabaseConfigured()) {
    return { status: "unauthenticated" };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user || !user.email) {
    return { status: "unauthenticated" };
  }

  const appRole = user.app_metadata?.role;
  if (appRole === "admin" || appRole === "super_admin") {
    return {
      status: "authorized",
      admin: { id: user.id, email: user.email, role: appRole },
    };
  }

  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const adminClient = createSupabaseAdminClient();
    const { data: adminRow } = await adminClient
      .from("crm_admins")
      .select("role")
      .eq("user_id", user.id)
      .maybeSingle();

    if (adminRow) {
      return {
        status: "authorized",
        admin: { id: user.id, email: user.email, role: adminRow.role },
      };
    }
  }

  return { status: "not_admin", email: user.email };
}

export async function getAuthenticatedAdmin(): Promise<AdminUser | null> {
  const state = await getAdminAuthState();
  return state.status === "authorized" ? state.admin : null;
}
