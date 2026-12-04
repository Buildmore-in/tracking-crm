export type ConsentStatus = "granted" | "denied" | "pending";

export type JourneyStatus =
  | "browsing"
  | "cart_active"
  | "checkout_started"
  | "purchased"
  | "abandoned";

export type CartStatus = "active" | "abandoned" | "converted" | "cleared";

export type CheckoutStatus =
  | "in_progress"
  | "payment_attempted"
  | "payment_failed"
  | "completed"
  | "abandoned";

export interface VisitorProfile {
  id: string;
  visitor_id: string;
  firebase_uid: string | null;
  customer_name: string | null;
  customer_email: string | null;
  first_seen_at: string;
  last_seen_at: string;
  total_sessions: number;
  total_orders: number;
  total_revenue: number;
  consent_status: ConsentStatus;
  created_at: string;
  updated_at: string;
}

export interface VisitorSession {
  id: string;
  visitor_id: string;
  session_id: string;
  customer_id: string | null;
  started_at: string;
  last_activity_at: string;
  ended_at: string | null;
  entry_page: string | null;
  exit_page: string | null;
  current_page: string | null;
  current_activity: string | null;
  referrer: string | null;
  source: string | null;
  medium: string | null;
  campaign: string | null;
  device_type: string | null;
  browser: string | null;
  operating_system: string | null;
  consent_status: ConsentStatus;
  created_at: string;
}

export interface BehaviourEvent {
  id: string;
  event_id: string;
  visitor_id: string;
  session_id: string;
  customer_id: string | null;
  event_name: string;
  page_url: string | null;
  page_title: string | null;
  previous_page: string | null;
  product_id: string | null;
  product_name: string | null;
  category: string | null;
  brand: string | null;
  quantity: number | null;
  value: number | null;
  currency: string;
  event_properties: Record<string, unknown>;
  occurred_at: string;
  received_at: string;
}

export interface CartItem {
  product_id: string;
  product_name: string;
  category?: string;
  brand?: string;
  quantity: number;
  price: number;
}

export interface CartSnapshot {
  id: string;
  visitor_id: string;
  session_id: string;
  customer_id: string | null;
  cart_id: string;
  items: CartItem[];
  item_count: number;
  cart_value: number;
  currency: string;
  status: CartStatus;
  updated_at: string;
  created_at: string;
}

export interface CheckoutSession {
  id: string;
  visitor_id: string;
  session_id: string;
  customer_id: string | null;
  cart_id: string;
  checkout_step: string;
  checkout_status: CheckoutStatus;
  cart_value: number;
  started_at: string;
  last_activity_at: string;
  completed_at: string | null;
  order_id: string | null;
}

export interface CustomerJourney {
  id: string;
  visitor_id: string;
  session_id: string;
  customer_id: string | null;
  journey_status: JourneyStatus;
  entry_page: string | null;
  exit_page: string | null;
  total_events: number;
  session_duration: number;
  converted: boolean;
  order_id: string | null;
  revenue: number;
  created_at: string;
  updated_at: string;
}

export interface OrderRecord {
  id: string;
  external_order_id: string;
  customer_id: string | null;
  visitor_id: string | null;
  session_id: string | null;
  order_value: number;
  currency: string;
  payment_status: string;
  order_status: string;
  products: CartItem[];
  confirmed_at: string;
  created_at: string;
}

export interface CrmSettings {
  id: string;
  website_id: string;
  tracking_api_url: string;
  allowed_origins: string[];
  tracking_enabled: boolean;
  require_consent: boolean;
  mask_sensitive_inputs: boolean;
  cart_abandonment_window_minutes: number;
  data_retention_days: number;
  updated_at: string;
}

export interface SessionReplayEvent {
  id: string;
  visitor_id: string;
  session_id: string;
  event_type: "dom_snapshot" | "click" | "scroll" | "navigation" | "input_masked";
  page_url: string;
  x: number | null;
  y: number | null;
  viewport_width: number | null;
  viewport_height: number | null;
  scroll_depth: number | null;
  target_selector: string | null;
  payload: Record<string, unknown>;
  occurred_at: string;
}
