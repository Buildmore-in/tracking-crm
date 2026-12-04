import React from "react";
import type { LucideIcon } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface KpiCardProps {
  label: string;
  value: React.ReactNode;
  icon?: LucideIcon;
  hint?: string;
  loading?: boolean;
  highlight?: boolean;
}

export function KpiCard({
  label,
  value,
  icon: Icon,
  hint,
  loading = false,
  highlight = false,
}: KpiCardProps) {
  return (
    <Card className="min-h-[108px] flex flex-col justify-between">
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2 pt-4 px-4">
        <CardTitle className="text-xs font-medium text-muted-foreground truncate">
          {label}
        </CardTitle>
        {Icon && (
          <Icon
            className={cn("h-4 w-4 shrink-0", highlight ? "text-primary" : "text-muted-foreground")}
          />
        )}
      </CardHeader>
      <CardContent className="px-4 pb-4 pt-0">
        {loading ? (
          <div className="h-7 w-20 animate-pulse rounded bg-secondary" />
        ) : (
          <div
            className={cn(
              "text-2xl font-bold tracking-tight tabular-nums",
              highlight ? "text-primary" : "text-foreground"
            )}
          >
            {value}
          </div>
        )}
        {hint && <p className="mt-1 text-[11px] text-muted-foreground truncate">{hint}</p>}
      </CardContent>
    </Card>
  );
}
