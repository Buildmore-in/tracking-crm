"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  GitBranch,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  MousePointerClick,
  Package,
  Settings,
  ShoppingCart,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

const navGroups = [
  {
    title: "Overview",
    items: [{ href: "/dashboard", label: "Dashboard", icon: LayoutDashboard }],
  },
  {
    title: "Visitors & Journeys",
    items: [
      { href: "/visitors", label: "Visitors", icon: Users },
      { href: "/sessions", label: "Sessions", icon: Activity },
      { href: "/journeys", label: "Journeys", icon: GitBranch },
      { href: "/replay", label: "Replay & Heatmaps", icon: MousePointerClick },
    ],
  },
  {
    title: "Commerce & Funnel",
    items: [
      { href: "/carts", label: "Cart Analytics", icon: ShoppingCart },
      { href: "/checkout", label: "Checkout", icon: CreditCard },
      { href: "/products", label: "Products", icon: Package },
    ],
  },
  {
    title: "Acquisition & Admin",
    items: [
      { href: "/campaigns", label: "Campaigns", icon: Megaphone },
      { href: "/customers", label: "Customers", icon: UserCheck },
      { href: "/settings", label: "Settings", icon: Settings },
    ],
  },
];

export function CrmShell({
  children,
  adminEmail,
}: {
  children: React.ReactNode;
  adminEmail?: string;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const desktopNavRef = useRef<HTMLElement | null>(null);
  const mainScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const nav = desktopNavRef.current;
    if (nav) {
      try {
        const saved = window.sessionStorage.getItem("bm_sidebar_scroll");
        if (saved !== null) {
          nav.scrollTop = Number(saved);
        }
      } catch {
        // Ignore storage errors
      }
    }
    mainScrollRef.current?.scrollTo({ top: 0 });
  }, [pathname]);

  function handleNavKeyDown(e: React.KeyboardEvent<HTMLElement>) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Home" && e.key !== "End") {
      return;
    }
    const links = Array.from(
      e.currentTarget.querySelectorAll<HTMLAnchorElement>("a[data-crm-nav-item='true']")
    );
    if (links.length === 0) return;

    const currentIndex = links.findIndex((el) => el === document.activeElement);
    let nextIndex = 0;

    if (e.key === "ArrowDown") {
      nextIndex = currentIndex >= 0 ? (currentIndex + 1) % links.length : 0;
    } else if (e.key === "ArrowUp") {
      nextIndex = currentIndex >= 0 ? (currentIndex - 1 + links.length) % links.length : links.length - 1;
    } else if (e.key === "Home") {
      nextIndex = 0;
    } else if (e.key === "End") {
      nextIndex = links.length - 1;
    }

    e.preventDefault();
    links[nextIndex]?.focus();
  }

  function handleDesktopNavScroll() {
    const nav = desktopNavRef.current;
    if (!nav) return;
    try {
      window.sessionStorage.setItem("bm_sidebar_scroll", String(nav.scrollTop));
    } catch {
      // Ignore storage errors
    }
  }

  async function handleLogout() {
    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
    } finally {
      window.location.assign("/login");
    }
  }

  const renderNav = (isMobile = false) => (
    <nav
      ref={isMobile ? undefined : desktopNavRef}
      onScroll={isMobile ? undefined : handleDesktopNavScroll}
      onKeyDown={handleNavKeyDown}
      className="crm-scroll flex-1 space-y-3.5 p-3 overflow-y-auto overscroll-contain"
      aria-label="CRM Navigation"
    >
      {navGroups.map((group) => (
        <div key={group.title} className="space-y-0.5">
          {(!collapsed || isMobile) && (
            <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80">
              {group.title}
            </p>
          )}
          {group.items.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname?.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                data-crm-nav-item="true"
                onClick={isMobile ? () => setMobileOpen(false) : undefined}
                title={collapsed && !isMobile ? item.label : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  collapsed && !isMobile && "justify-center px-2",
                  active
                    ? "bg-primary/15 text-primary border border-primary/25"
                    : "text-muted-foreground border border-transparent hover:bg-secondary hover:text-foreground"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen md:h-screen md:overflow-hidden flex bg-background text-foreground">
      <aside
        className={cn(
          "hidden md:flex md:h-full md:flex-col border-r border-border bg-sidebar text-sidebar-foreground transition-all duration-200 shrink-0",
          collapsed ? "md:w-[72px]" : "md:w-64"
        )}
      >
        <div
          className={cn(
            "flex h-16 items-center border-b border-border px-4 shrink-0",
            collapsed ? "justify-center" : "justify-between"
          )}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-white p-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/buildmore-logo.png"
                alt="BuildMore Logo"
                className="h-full w-full object-contain"
              />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="text-sm font-semibold tracking-tight text-foreground truncate">
                  BuildMore CRM
                </p>
                <p className="text-[11px] text-muted-foreground truncate">Behaviour Analytics</p>
              </div>
            )}
          </div>
          {!collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              className="rounded-md p-1 text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="Collapse sidebar"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
        </div>

        {renderNav(false)}

        <div className="border-t border-border p-3 space-y-2 shrink-0">
          {collapsed && (
            <Button
              variant="ghost"
              size="sm"
              className="w-full justify-center"
              onClick={() => setCollapsed(false)}
              aria-label="Expand sidebar"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          )}
          {!collapsed && adminEmail && (
            <div className="px-1 truncate text-xs text-muted-foreground" title={adminEmail}>
              Signed in as <span className="text-foreground font-medium">{adminEmail}</span>
            </div>
          )}
          <Button
            variant="outline"
            size="sm"
            className={cn("w-full gap-2", collapsed ? "justify-center px-0" : "justify-start")}
            onClick={handleLogout}
            title="Sign Out"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Sign Out</span>}
          </Button>
        </div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="fixed inset-0 bg-black/60" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 flex w-64 flex-col bg-sidebar text-sidebar-foreground border-r border-border">
            <div className="flex h-16 items-center justify-between border-b border-border px-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-md border border-border bg-white p-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/buildmore-logo.png"
                    alt="BuildMore Logo"
                    className="h-full w-full object-contain"
                  />
                </div>
                <span className="text-sm font-semibold">BuildMore CRM</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-md p-1.5 text-muted-foreground hover:text-foreground"
                aria-label="Close navigation"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNav(true)}
            <div className="border-t border-border p-4 space-y-2">
              {adminEmail && (
                <p className="truncate text-xs text-muted-foreground">{adminEmail}</p>
              )}
              <Button
                variant="outline"
                size="sm"
                className="w-full justify-start gap-2"
                onClick={handleLogout}
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </Button>
            </div>
          </aside>
        </div>
      )}

      <div
        ref={mainScrollRef}
        className="flex flex-1 flex-col min-w-0 md:h-full md:overflow-y-auto md:overscroll-contain"
      >
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-border bg-sidebar/90 px-4 md:px-6 backdrop-blur">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="md:hidden rounded-md p-2 text-muted-foreground hover:bg-secondary hover:text-foreground"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-semibold text-foreground md:hidden truncate">
              BuildMore CRM
            </span>
            <span className="hidden md:inline text-sm text-muted-foreground truncate">
              BuildMore.in Customer Behaviour Intelligence
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle />
          </div>
        </header>

        <main className="flex-1">
          <div className="mx-auto w-full max-w-[1440px] px-4 py-6 md:px-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
