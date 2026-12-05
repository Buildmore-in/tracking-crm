"use client";

import React, { useState } from "react";
import { Check, Copy, Eye, EyeOff, UserCheck, UserX } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface VisitorIdentityProps {
  visitorId: string;
  customerName?: string | null;
  customerPhone?: string | null;
  customerEmail?: string | null;
  firebaseUid?: string | null;
  compact?: boolean;
  className?: string;
}

export function maskPhoneNumber(phone: string): string {
  const trimmed = phone.trim();
  if (trimmed.length <= 6) return "••••••";
  const prefix = trimmed.slice(0, Math.min(6, trimmed.length - 4));
  const suffix = trimmed.slice(-4);
  return `${prefix}••• ••${suffix}`;
}

export function VisitorIdentity({
  visitorId,
  customerName,
  customerPhone,
  customerEmail,
  firebaseUid,
  compact = false,
  className,
}: VisitorIdentityProps) {
  const [copied, setCopied] = useState(false);
  const [showPhone, setShowPhone] = useState(false);

  const isRegistered = Boolean(firebaseUid || customerName || customerEmail);

  function handleCopy(e: React.MouseEvent) {
    e.stopPropagation();
    try {
      navigator.clipboard.writeText(visitorId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard errors
    }
  }

  function handleTogglePhone(e: React.MouseEvent) {
    e.stopPropagation();
    setShowPhone((prev) => !prev);
  }

  return (
    <div className={cn("space-y-1 min-w-0", className)}>
      <div className="flex flex-wrap items-center gap-1.5">
        {isRegistered ? (
          <>
            <UserCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
            <span className={cn("font-semibold text-foreground", compact ? "text-xs" : "text-sm")}>
              {customerName || "Registered Customer"}
            </span>
            <Badge variant="success" className="text-[10px] px-1.5 py-0">
              Registered
            </Badge>
          </>
        ) : (
          <>
            <UserX className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            <span className={cn("font-medium text-foreground", compact ? "text-xs" : "text-sm")}>
              Anonymous Visitor
            </span>
          </>
        )}
      </div>

      {isRegistered && customerPhone && (
        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground tabular-nums">
          <span>
            Mobile:{" "}
            <span className="text-foreground font-medium">
              {showPhone ? customerPhone : maskPhoneNumber(customerPhone)}
            </span>
          </span>
          <button
            type="button"
            onClick={handleTogglePhone}
            title={showPhone ? "Hide mobile number" : "Reveal mobile number"}
            aria-label={showPhone ? "Hide mobile number" : "Reveal mobile number"}
            className="inline-flex h-4 w-4 items-center justify-center rounded text-muted-foreground hover:text-foreground"
          >
            {showPhone ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
          </button>
        </div>
      )}

      {isRegistered && customerEmail && (
        <p className="text-[11px] text-muted-foreground truncate" title={customerEmail}>
          Email: <span className="text-foreground">{customerEmail}</span>
        </p>
      )}

      <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <span className="shrink-0">Visitor ID:</span>
        <span className="font-mono truncate max-w-[190px]" title={visitorId}>
          {visitorId}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          title="Copy full Visitor ID"
          aria-label={`Copy Visitor ID ${visitorId}`}
          className="inline-flex h-5 items-center gap-1 rounded border border-border bg-card px-1.5 text-[10px] text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring shrink-0"
        >
          {copied ? (
            <>
              <Check className="h-2.5 w-2.5 text-emerald-500" />
              <span className="text-emerald-500">Copied</span>
            </>
          ) : (
            <Copy className="h-2.5 w-2.5" />
          )}
        </button>
      </div>
    </div>
  );
}
