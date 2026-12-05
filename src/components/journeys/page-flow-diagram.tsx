"use client";

import React from "react";
import { ArrowRight } from "lucide-react";
import { EmptyState } from "@/components/ui/states";
import { formatPageLabel } from "@/lib/analytics/formatting";

export interface PageTransition {
  from: string;
  to: string;
  count: number;
}

export function PageFlowDiagram({ transitions }: { transitions: PageTransition[] }) {
  if (transitions.length === 0) {
    return (
      <EmptyState
        title="No page transitions yet"
        description="Navigation paths and exit transitions will appear as sessions are recorded."
      />
    );
  }

  const maxCount = Math.max(...transitions.map((t) => t.count), 1);

  return (
    <div className="space-y-2.5">
      {transitions.map((t, index) => {
        const widthPct = Math.max(12, Math.round((t.count / maxCount) * 100));
        return (
          <div
            key={`${t.from}-${t.to}-${index}`}
            className="rounded-lg border border-border bg-muted/40 p-3 space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="rounded bg-secondary px-2 py-0.5 text-foreground truncate max-w-[200px]">
                  {t.from === "Exit" ? "Exit" : formatPageLabel(t.from)}
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-primary shrink-0" />
                <span className="rounded bg-primary/15 border border-primary/30 px-2 py-0.5 text-primary truncate max-w-[200px]">
                  {t.to === "Exit" ? "Exit" : formatPageLabel(t.to)}
                </span>
              </div>
              <span className="font-semibold text-foreground tabular-nums">{t.count} sessions</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-secondary overflow-hidden">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${widthPct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
