export type TrackingConsent = "granted" | "denied" | "pending";

const CONSENT_STORAGE_KEY = "bm_crm_consent";
const SENSITIVE_KEY_PATTERN =
  /pass(word)?|otp|cvv|cvc|card|pan|upi|pin|secret|token|authorization|address|street|pincode/i;

export function getStoredConsent(): TrackingConsent {
  try {
    if (typeof window === "undefined") return "pending";
    const val = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (val === "granted" || val === "denied" || val === "pending") {
      return val;
    }
  } catch {
    // Ignore storage access errors
  }
  return "granted";
}

export function setStoredConsent(consent: TrackingConsent): void {
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(CONSENT_STORAGE_KEY, consent);
    }
  } catch {
    // Ignore storage access errors
  }
}

export function sanitizeSdkProperties(
  props?: Record<string, unknown>
): Record<string, unknown> {
  if (!props) return {};
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(props)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      continue;
    }
    if (value && typeof value === "object" && !Array.isArray(value)) {
      cleaned[key] = sanitizeSdkProperties(value as Record<string, unknown>);
    } else {
      cleaned[key] = value;
    }
  }
  return cleaned;
}

export function isSensitiveElement(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName.toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select") {
    const input = el as HTMLInputElement;
    const type = (input.type || "").toLowerCase();
    const nameOrId = `${input.name || ""} ${input.id || ""} ${input.autocomplete || ""}`;
    if (type === "password" || type === "hidden") return true;
    if (SENSITIVE_KEY_PATTERN.test(nameOrId)) return true;
    if (el.hasAttribute("data-bm-mask") || el.hasAttribute("data-private")) return true;
  }
  return false;
}
