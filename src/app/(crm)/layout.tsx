import React, { Suspense } from "react";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { CrmShell } from "@/components/layout/crm-shell";
import { getAdminAuthState } from "@/lib/security/auth";

export const instant = false;

async function AuthenticatedCrmShell({ children }: { children: React.ReactNode }) {
  await io();
  const authState = await getAdminAuthState();
  if (authState.status === "unauthenticated") {
    redirect("/login");
  }
  if (authState.status === "not_admin") {
    redirect("/login?error=not_admin");
  }

  return <CrmShell adminEmail={authState.admin.email}>{children}</CrmShell>;
}

export default function CrmLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background text-foreground flex items-center justify-center text-sm text-muted-foreground">
          Loading BuildMore CRM...
        </div>
      }
    >
      <AuthenticatedCrmShell>{children}</AuthenticatedCrmShell>
    </Suspense>
  );
}
