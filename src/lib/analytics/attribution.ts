export type NormalizedTrafficSource =
  | "Google Ads"
  | "Meta Ads"
  | "Organic Search"
  | "Direct"
  | "Referral"
  | "WhatsApp"
  | "Email"
  | "Other"
  | "Unknown";

const AD_INFRA_DOMAINS = [
  "safeframe.googlesyndication.com",
  "googlesyndication.com",
  "doubleclick.net",
  "googleadservices.com",
  "googletagmanager.com",
  "google-analytics.com",
  "connect.facebook.net",
  "ampproject.org",
  "adservice.google",
];

const PAID_MEDIUMS = new Set(["cpc", "ppc", "paid", "paidsearch", "paidsocial", "display", "ads"]);
const SEARCH_DOMAINS = ["google.", "bing.", "yahoo.", "duckduckgo.", "ecosia.", "baidu."];

export function isInfrastructureDomain(value: string): boolean {
  const lower = value.toLowerCase();
  return AD_INFRA_DOMAINS.some((domain) => lower.includes(domain));
}

export function normalizeTrafficSource(input: {
  source?: string | null;
  medium?: string | null;
  campaign?: string | null;
  referrer?: string | null;
  entryPage?: string | null;
}): NormalizedTrafficSource {
  const src = (input.source ?? "").trim().toLowerCase();
  const med = (input.medium ?? "").trim().toLowerCase();
  const ref = (input.referrer ?? "").trim().toLowerCase();
  const entry = (input.entryPage ?? "").trim().toLowerCase();

  const hasGoogleClickId =
    entry.includes("gclid=") || entry.includes("gbraid=") || entry.includes("wbraid=");
  const hasMetaClickId = entry.includes("fbclid=");

  // 1. Google Ads (paid attribution or click IDs only)
  if (
    hasGoogleClickId ||
    src === "google_ads" ||
    src === "adwords" ||
    ((src === "google" || src.includes("google.")) && PAID_MEDIUMS.has(med))
  ) {
    return "Google Ads";
  }

  // 2. Meta Ads (Facebook/Instagram/Audience Network paid attribution only)
  if (
    src === "meta_ads" ||
    src === "fb_ads" ||
    src === "ig_ads" ||
    ((src === "meta" ||
      src === "facebook" ||
      src === "instagram" ||
      src === "fb" ||
      src === "ig" ||
      src === "an") &&
      (PAID_MEDIUMS.has(med) || hasMetaClickId)) ||
    (hasMetaClickId && (Boolean(input.campaign) || PAID_MEDIUMS.has(med)))
  ) {
    return "Meta Ads";
  }

  // 3. WhatsApp
  if (
    src.includes("whatsapp") ||
    src === "wa" ||
    ref.includes("whatsapp.com") ||
    ref.includes("wa.me")
  ) {
    return "WhatsApp";
  }

  // 4. Email
  if (med === "email" || src === "email" || src === "newsletter") {
    return "Email";
  }

  // 5. Direct
  if ((!src || src === "direct") && (!ref || ref === "direct")) {
    return "Direct";
  }

  // 6. Filter out ad infrastructure / safeframe / tracking pixel domains
  if ((src && isInfrastructureDomain(src)) || (ref && isInfrastructureDomain(ref))) {
    return "Other";
  }

  // 7. Organic Search
  if (
    med === "organic" ||
    SEARCH_DOMAINS.some((d) => src.includes(d) || src === d.replace(".", "") || ref.includes(d))
  ) {
    return "Organic Search";
  }

  // 8. Legitimate Referral
  if (src && src !== "unknown" && src !== "(not set)" && src !== "(none)") {
    return "Referral";
  }

  return "Unknown";
}

export function cleanCampaignLabel(campaign: string | null | undefined): {
  label: string;
  rawId: string | null;
} {
  const trimmed = (campaign ?? "").trim();
  if (!trimmed || trimmed === "(none)") {
    return { label: "Unattributed Campaign", rawId: null };
  }
  if (isInfrastructureDomain(trimmed)) {
    return { label: "Other Campaign", rawId: null };
  }
  // If purely numeric or long opaque ID, treat as ID with readable fallback
  if (/^\d{8,}$/.test(trimmed)) {
    return { label: `Campaign #${trimmed.slice(-6)}`, rawId: trimmed };
  }
  return { label: trimmed, rawId: null };
}
