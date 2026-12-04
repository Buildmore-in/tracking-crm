"use client";

import React, { useEffect, useState } from "react";
import { Check, Copy, Save, ShieldCheck } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { ErrorBanner, LoadingSkeleton } from "@/components/ui/states";
import type { CrmSettings } from "@/types";

export default function SettingsPage() {
  const [settings, setSettings] = useState<CrmSettings | null>(null);
  const [originsText, setOriginsText] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/settings");
        const data = await res.json();
        if (!res.ok) {
          setError(data.error ?? "Failed to load settings");
          return;
        }
        if (data.settings) {
          setSettings(data.settings);
          setOriginsText((data.settings.allowed_origins ?? []).join("\n"));
        }
      } catch {
        setError("Failed to connect to settings API.");
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setError(null);
    setStatusMessage(null);

    try {
      const allowed_origins = originsText
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);

      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          website_id: settings.website_id,
          tracking_api_url: settings.tracking_api_url,
          allowed_origins,
          tracking_enabled: settings.tracking_enabled,
          require_consent: settings.require_consent,
          mask_sensitive_inputs: settings.mask_sensitive_inputs,
          cart_abandonment_window_minutes: Number(settings.cart_abandonment_window_minutes),
          data_retention_days: Number(settings.data_retention_days),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to save settings");
        return;
      }
      setSettings(data.settings);
      setStatusMessage("CRM settings saved.");
    } catch {
      setError("Network error while saving settings.");
    } finally {
      setSaving(false);
    }
  }

  const originBase =
    typeof window !== "undefined" ? window.location.origin : "https://YOUR-CRM-URL.vercel.app";
  const apiUrl = settings?.tracking_api_url || `${originBase}/api`;
  const scriptSnippet = `<script src="${originBase}/tracker.js" defer></script>\n<script>\n  window.addEventListener("DOMContentLoaded", function () {\n    if (window.BuildmoreAnalytics) {\n      window.BuildmoreAnalytics.init({\n        siteId: "${settings?.website_id ?? "buildmore"}",\n        apiUrl: "${apiUrl}",\n        debug: false\n      });\n    }\n  });\n</script>`;

  function copySnippet() {
    navigator.clipboard.writeText(scriptSnippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="CRM Settings & SDK"
        description="Configure tracking origins, privacy rules, abandonment windows, and SDK installation."
        actions={
          <Badge variant={settings?.tracking_enabled ? "success" : "warning"}>
            {settings?.tracking_enabled ? "Tracking Active" : "Tracking Paused"}
          </Badge>
        }
      />

      {error && <ErrorBanner message={error} />}
      {statusMessage && (
        <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-400">
          {statusMessage}
        </div>
      )}

      {loading ? (
        <LoadingSkeleton rows={6} />
      ) : (
        settings && (
          <form onSubmit={handleSave} className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Tracking &amp; Origin Configuration</CardTitle>
                <CardDescription>
                  Manage Website ID, API endpoint, and CORS-allowed origins.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="website-id" className="text-sm font-medium">
                    Website ID
                  </label>
                  <Input
                    id="website-id"
                    type="text"
                    value={settings.website_id}
                    onChange={(e) => setSettings({ ...settings, website_id: e.target.value })}
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="tracking-api-url" className="text-sm font-medium">
                    Tracking API URL
                  </label>
                  <Input
                    id="tracking-api-url"
                    type="text"
                    value={settings.tracking_api_url}
                    placeholder={`${originBase}/api`}
                    onChange={(e) =>
                      setSettings({ ...settings, tracking_api_url: e.target.value })
                    }
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="allowed-origins" className="text-sm font-medium">
                    Allowed Website Origins (one per line)
                  </label>
                  <textarea
                    id="allowed-origins"
                    rows={4}
                    value={originsText}
                    onChange={(e) => setOriginsText(e.target.value)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-mono text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="abandonment-window" className="text-sm font-medium">
                      Abandonment Window (mins)
                    </label>
                    <Input
                      id="abandonment-window"
                      type="number"
                      min={5}
                      max={1440}
                      value={settings.cart_abandonment_window_minutes}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          cart_abandonment_window_minutes: Number(e.target.value),
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="retention-days" className="text-sm font-medium">
                      Data Retention (days)
                    </label>
                    <Input
                      id="retention-days"
                      type="number"
                      min={30}
                      max={3650}
                      value={settings.data_retention_days}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          data_retention_days: Number(e.target.value),
                        })
                      }
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-primary" />
                    Privacy, Consent &amp; Event Status
                  </CardTitle>
                  <CardDescription>
                    Enforce consent checks and sensitive input masking across all sessions.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <label className="flex items-center justify-between gap-4 rounded-lg border border-border p-3 cursor-pointer hover:bg-secondary/20 transition-colors">
                    <div>
                      <p className="text-sm font-medium">Enable Event Tracking</p>
                      <p className="text-xs text-muted-foreground">
                        Master switch for ingestion endpoints.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.tracking_enabled}
                      onChange={(e) =>
                        setSettings({ ...settings, tracking_enabled: e.target.checked })
                      }
                      className="h-4 w-4 accent-[#ff7518]"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-4 rounded-lg border border-border p-3 cursor-pointer hover:bg-secondary/20 transition-colors">
                    <div>
                      <p className="text-sm font-medium">Require Visitor Consent</p>
                      <p className="text-xs text-muted-foreground">
                        Respect consent status before persisting behavioural events.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.require_consent}
                      onChange={(e) =>
                        setSettings({ ...settings, require_consent: e.target.checked })
                      }
                      className="h-4 w-4 accent-[#ff7518]"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-4 rounded-lg border border-border p-3 cursor-pointer hover:bg-secondary/20 transition-colors">
                    <div>
                      <p className="text-sm font-medium">Mask Sensitive Inputs</p>
                      <p className="text-xs text-muted-foreground">
                        Never record passwords, OTPs, card numbers, CVVs, or full addresses.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.mask_sensitive_inputs}
                      onChange={(e) =>
                        setSettings({ ...settings, mask_sensitive_inputs: e.target.checked })
                      }
                      className="h-4 w-4 accent-[#ff7518]"
                    />
                  </label>

                  <Button type="submit" disabled={saving} className="w-full gap-2">
                    <Save className="h-4 w-4" />
                    {saving ? "Saving..." : "Save Configuration"}
                  </Button>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <CardTitle>SDK Installation Snippet</CardTitle>
                      <CardDescription>
                        Add to BuildMore.in without blocking storefront rendering.
                      </CardDescription>
                    </div>
                    <Button type="button" variant="outline" size="sm" onClick={copySnippet}>
                      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied ? "Copied" : "Copy"}
                    </Button>
                  </div>
                </CardHeader>
                <CardContent>
                  <pre className="overflow-x-auto rounded-lg border border-border bg-muted/50 p-3 text-xs text-foreground font-mono">
                    {scriptSnippet}
                  </pre>
                </CardContent>
              </Card>
            </div>
          </form>
        )
      )}
    </div>
  );
}
