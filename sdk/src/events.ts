import { generateId } from "./session";
import { sanitizeSdkProperties } from "./privacy";

export interface BehaviourEventPayload {
  event_id: string;
  visitor_id: string;
  session_id: string;
  event_name: string;
  page_url?: string;
  page_title?: string;
  previous_page?: string;
  product_id?: string;
  product_name?: string;
  category?: string;
  brand?: string;
  quantity?: number;
  value?: number;
  currency?: string;
  event_properties?: Record<string, unknown>;
  occurred_at: string;
}

export function createBehaviourEvent(params: {
  visitorId: string;
  sessionId: string;
  eventName: string;
  previousPage?: string;
  productId?: string;
  productName?: string;
  category?: string;
  brand?: string;
  quantity?: number;
  value?: number;
  currency?: string;
  properties?: Record<string, unknown>;
}): BehaviourEventPayload {
  const pageUrl =
    typeof window !== "undefined" ? window.location.pathname + window.location.search : undefined;
  const pageTitle = typeof document !== "undefined" ? document.title : undefined;

  return {
    event_id: generateId("evt"),
    visitor_id: params.visitorId,
    session_id: params.sessionId,
    event_name: params.eventName,
    page_url: pageUrl,
    page_title: pageTitle,
    previous_page: params.previousPage,
    product_id: params.productId,
    product_name: params.productName,
    category: params.category,
    brand: params.brand,
    quantity: params.quantity,
    value: params.value,
    currency: params.currency ?? "INR",
    event_properties: sanitizeSdkProperties(params.properties),
    occurred_at: new Date().toISOString(),
  };
}
