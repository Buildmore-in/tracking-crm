import React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface ModulePlaceholderProps {
  title: string;
  description: string;
  phase: string;
}

export function ModulePlaceholder({ title, description, phase }: ModulePlaceholderProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="text-sm text-muted-foreground mt-1">{description}</p>
        </div>
        <Badge>{phase}</Badge>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Module Scaffold Ready</CardTitle>
          <CardDescription>
            This route is part of the Phase 0 architecture scaffold. Live database queries and
            realtime visualizations will be connected in {phase}.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            No placeholder or fabricated analytics data is displayed here.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
