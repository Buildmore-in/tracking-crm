import { z } from "zod";

const SENSITIVE_KEY_PATTERN =
  /pass(word)?|otp|cvv|cvc|card|pan|upi|pin|secret|token|authorization|address|street|pincode/i;

export function sanitizeProperties(
  props: Record<string, unknown> | undefined
): Record<string, unknown> {
  if (!props) return {};
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(props)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      continue;
    }
    if (value && typeof value === "object" && !Array.isArray(value)) {
      cleaned[key] = sanitizeProperties(value as Record<string, unknown>);
    } else {
      cleaned[key] = value;
    }
  }
  return cleaned;
}

export const consentStatusSchema = z.enum(["granted", "denied", "pending"]);

export const sessionInputSchema = z.object({
  visitor_id: z.string().min(4).max(128),
  session_id: z.string().min(4).max(128),
  entry_page: z.string().max(2048).optional(),
  exit_page: z.string().max(2048).optional(),
  current_page: z.string().max(2048).optional(),
  current_activity: z.string().max(256).optional(),
  referrer: z.string().max(2048).optional(),
  source: z.string().max(128).optional(),
  medium: z.string().max(128).optional(),
  campaign: z.string().max(256).optional(),
  device_type: z.string().max(64).optional(),
  browser: z.string().max(64).optional(),
  operating_system: z.string().max(64).optional(),
  consent_status: consentStatusSchema.optional().default("granted"),
  started_at: z.string().datetime().optional(),
  last_activity_at: z.string().datetime().optional(),
  ended_at: z.string().datetime().optional(),
});

export const behaviourEventInputSchema = z.object({
  event_id: z.string().min(4).max(128),
  visitor_id: z.string().min(4).max(128),
  session_id: z.string().min(4).max(128),
  event_name: z.string().min(1).max(128),
  page_url: z.string().max(2048).optional(),
  page_title: z.string().max(512).optional(),
  previous_page: z.string().max(2048).optional(),
  product_id: z.string().max(128).optional(),
  product_name: z.string().max(512).optional(),
  category: z.string().max(128).optional(),
  brand: z.string().max(128).optional(),
  quantity: z.number().int().min(0).max(100000).optional(),
  value: z.number().min(0).max(100000000).optional(),
  currency: z.string().min(3).max(8).optional().default("INR"),
  event_properties: z.record(z.string(), z.unknown()).optional(),
  occurred_at: z.string().datetime().optional(),
});

export const ingestEventsRequestSchema = z.object({
  site_id: z.string().min(1).max(64).optional(),
  session: sessionInputSchema.partial().optional(),
  events: z.array(behaviourEventInputSchema).min(1).max(100),
});

export const cartItemSchema = z.object({
  product_id: z.string().min(1).max(128),
  product_name: z.string().min(1).max(512),
  category: z.string().max(128).optional(),
  brand: z.string().max(128).optional(),
  quantity: z.number().int().min(1).max(100000),
  price: z.number().min(0).max(100000000),
});

export const cartSnapshotInputSchema = z.object({
  visitor_id: z.string().min(4).max(128),
  session_id: z.string().min(4).max(128),
  cart_id: z.string().min(4).max(128),
  items: z.array(cartItemSchema).max(200),
  item_count: z.number().int().min(0).max(100000),
  cart_value: z.number().min(0).max(100000000),
  currency: z.string().min(3).max(8).optional().default("INR"),
  status: z.enum(["active", "abandoned", "converted", "cleared"]).optional().default("active"),
});

export const checkoutUpdateInputSchema = z.object({
  visitor_id: z.string().min(4).max(128),
  session_id: z.string().min(4).max(128),
  cart_id: z.string().min(4).max(128),
  checkout_step: z.string().min(1).max(128),
  checkout_status: z
    .enum(["in_progress", "payment_attempted", "payment_failed", "completed", "abandoned"])
    .optional()
    .default("in_progress"),
  cart_value: z.number().min(0).max(100000000),
  order_id: z.string().max(128).optional(),
});

export const identityVerifyInputSchema = z.object({
  visitor_id: z.string().min(4).max(128),
  session_id: z.string().min(4).max(128),
  firebase_id_token: z.string().min(20).max(8192),
});

export const orderSyncInputSchema = z.object({
  external_order_id: z.string().min(2).max(128),
  customer_id: z.string().max(128).optional(),
  visitor_id: z.string().max(128).optional(),
  session_id: z.string().max(128).optional(),
  cart_id: z.string().max(128).optional(),
  order_value: z.number().min(0).max(100000000),
  currency: z.string().min(3).max(8).optional().default("INR"),
  payment_status: z.string().min(1).max(64).default("paid"),
  order_status: z.string().min(1).max(64).default("confirmed"),
  products: z.array(cartItemSchema).max(200).default([]),
  confirmed_at: z.string().datetime().optional(),
});

export const paymentSyncInputSchema = z.object({
  attempt_id: z.string().min(2).max(128),
  external_order_id: z.string().min(2).max(128),
  transaction_id: z.string().max(128).optional(),
  provider: z.string().min(2).max(64).default("razorpay"),
  payment_status: z.enum([
    "initiated",
    "pending",
    "successful",
    "failed",
    "cancelled",
    "refunded",
    "partially_refunded",
  ]),
  order_lifecycle_status: z
    .enum([
      "order_created",
      "payment_initiated",
      "payment_successful",
      "order_accepted",
      "order_delivered",
      "cancelled",
    ])
    .optional(),
  payment_method: z.string().max(64).optional(),
  amount: z.number().min(0).max(100000000),
  refunded_amount: z.number().min(0).max(100000000).optional().default(0),
  currency: z.string().min(3).max(8).optional().default("INR"),
  customer_id: z.string().max(128).optional(),
  visitor_id: z.string().max(128).optional(),
  session_id: z.string().max(128).optional(),
  failure_reason: z.string().max(256).optional(),
  verified_at: z.string().datetime().optional(),
});

export const replayEventInputSchema = z.object({
  event_type: z.enum(["dom_snapshot", "click", "scroll", "navigation", "input_masked"]),
  page_url: z.string().max(2048),
  x: z.number().min(0).max(20000).optional(),
  y: z.number().min(0).max(100000).optional(),
  viewport_width: z.number().int().min(1).max(20000).optional(),
  viewport_height: z.number().int().min(1).max(20000).optional(),
  scroll_depth: z.number().int().min(0).max(100).optional(),
  target_selector: z.string().max(512).optional(),
  payload: z.record(z.string(), z.unknown()).optional(),
  occurred_at: z.string().datetime().optional(),
});

export const ingestReplayRequestSchema = z.object({
  visitor_id: z.string().min(4).max(128),
  session_id: z.string().min(4).max(128),
  events: z.array(replayEventInputSchema).min(1).max(100),
});

export const crmSettingsUpdateSchema = z.object({
  website_id: z.string().min(2).max(64),
  tracking_api_url: z.string().max(512),
  allowed_origins: z.array(z.string().min(1).max(256)).max(50),
  tracking_enabled: z.boolean(),
  require_consent: z.boolean(),
  mask_sensitive_inputs: z.boolean(),
  cart_abandonment_window_minutes: z.number().int().min(5).max(1440),
  data_retention_days: z.number().int().min(30).max(3650),
});
