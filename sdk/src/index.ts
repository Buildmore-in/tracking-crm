import { SdkTransport } from "./client";
import { createBehaviourEvent, type BehaviourEventPayload } from "./events";
import { attachPageTracking } from "./page-tracking";
import { summarizeCart, type CartItemInput, type CartUpdatePayload } from "./cart-tracking";
import { type CheckoutStepInput } from "./checkout-tracking";
import {
  getStoredConsent,
  isSensitiveElement,
  setStoredConsent,
  type TrackingConsent,
} from "./privacy";
import {
  detectTrafficMetadata,
  getOrCreateSessionId,
  getOrCreateVisitorId,
  resetSessionStorage,
  type TrafficMetadata,
} from "./session";

export interface SdkConfig {
  siteId: string;
  apiUrl: string;
  debug?: boolean;
  enableReplay?: boolean;
}

class BuildmoreAnalyticsClient {
  private config: SdkConfig | null = null;
  private transport: SdkTransport | null = null;
  private visitorId = "";
  private sessionId = "";
  private consent: TrackingConsent = "granted";
  private traffic: TrafficMetadata = {
    device_type: "unknown",
    browser: "unknown",
    operating_system: "unknown",
  };
  private queue: BehaviourEventPayload[] = [];
  private replayQueue: Array<Record<string, unknown>> = [];
  private recentEventIds = new Set<string>();
  private flushTimer: ReturnType<typeof setInterval> | null = null;
  private cleanupPageTracking: (() => void) | null = null;
  private cleanupReplayTracking: (() => void) | null = null;
  private initialized = false;

  public init(config: SdkConfig): void {
    try {
      if (this.initialized) return;
      this.config = config;
      this.transport = new SdkTransport({
        apiUrl: config.apiUrl,
        siteId: config.siteId,
        debug: config.debug,
      });
      this.consent = getStoredConsent();
      this.visitorId = getOrCreateVisitorId();
      const sessionInfo = getOrCreateSessionId();
      this.sessionId = sessionInfo.sessionId;
      this.traffic = detectTrafficMetadata();
      this.initialized = true;

      if (this.consent === "granted") {
        if (sessionInfo.isNew) {
          const startEvt = createBehaviourEvent({
            visitorId: this.visitorId,
            sessionId: this.sessionId,
            eventName: "session_started",
          });
          startEvt.event_id = `evt_ses_start_${this.sessionId}`;
          this.enqueueEvent(startEvt);
        }
        this.page();
      }

      this.cleanupPageTracking = attachPageTracking({
        onPageView: (_nextUrl, prevUrl) => {
          this.page(undefined, undefined, prevUrl);
        },
        onScrollMilestone: (depth) => {
          this.track("scroll_depth", { depth_percent: depth });
        },
        onHeartbeat: () => {
          this.sendSessionHeartbeat();
        },
        onSessionEnd: () => {
          this.sendSessionHeartbeat(true);
          this.enqueueEvent(
            createBehaviourEvent({
              visitorId: this.visitorId,
              sessionId: this.sessionId,
              eventName: "session_ended",
            })
          );
          this.flush(true);
        },
      });

      if (config.enableReplay !== false) {
        this.attachReplayListeners();
      }

      if (typeof setInterval !== "undefined") {
        this.flushTimer = setInterval(() => this.flush(false), 3000);
      }

      this.transport.log("Initialized", {
        siteId: config.siteId,
        visitorId: this.visitorId,
        sessionId: this.sessionId,
      });
    } catch {
      // Never block host website
    }
  }

  public setConsent(consent: TrackingConsent): void {
    try {
      this.consent = consent;
      setStoredConsent(consent);
      if (consent === "denied") {
        this.queue = [];
        this.replayQueue = [];
      }
    } catch {
      // Ignore
    }
  }

  public track(
    eventName: string,
    properties?: Record<string, unknown>,
    product?: {
      product_id?: string;
      product_name?: string;
      category?: string;
      brand?: string;
      quantity?: number;
      value?: number;
      currency?: string;
    }
  ): void {
    try {
      if (!this.initialized || this.consent !== "granted") return;
      const evt = createBehaviourEvent({
        visitorId: this.visitorId,
        sessionId: this.sessionId,
        eventName,
        productId: product?.product_id,
        productName: product?.product_name,
        category: product?.category,
        brand: product?.brand,
        quantity: product?.quantity,
        value: product?.value,
        currency: product?.currency,
        properties,
      });
      this.enqueueEvent(evt);
    } catch {
      // Ignore
    }
  }

  public page(customUrl?: string, customTitle?: string, previousPage?: string): void {
    try {
      if (!this.initialized || this.consent !== "granted") return;
      const evt = createBehaviourEvent({
        visitorId: this.visitorId,
        sessionId: this.sessionId,
        eventName: "page_view",
        previousPage,
      });
      if (customUrl) evt.page_url = customUrl;
      if (customTitle) evt.page_title = customTitle;
      this.enqueueEvent(evt);
    } catch {
      // Ignore
    }
  }

  public identify(firebaseIdToken: string): void {
    try {
      if (!this.initialized || !this.transport || !firebaseIdToken) return;
      this.transport.sendBeaconOrFetch("/identity", {
        visitor_id: this.visitorId,
        session_id: this.sessionId,
        firebase_id_token: firebaseIdToken,
      });
    } catch {
      // Ignore
    }
  }

  public resetIdentity(): void {
    try {
      resetSessionStorage();
      const sessionInfo = getOrCreateSessionId();
      this.sessionId = sessionInfo.sessionId;
    } catch {
      // Ignore
    }
  }

  public addToCart(item: CartItemInput & { cart_id?: string }): void {
    this.track("add_to_cart", { cart_id: item.cart_id }, {
      product_id: item.product_id,
      product_name: item.product_name,
      category: item.category,
      brand: item.brand,
      quantity: item.quantity,
      value: Number((item.price * item.quantity).toFixed(2)),
    });
  }

  public removeFromCart(item: CartItemInput & { cart_id?: string }): void {
    this.track("remove_from_cart", { cart_id: item.cart_id }, {
      product_id: item.product_id,
      product_name: item.product_name,
      category: item.category,
      brand: item.brand,
      quantity: item.quantity,
      value: Number((item.price * item.quantity).toFixed(2)),
    });
  }

  public updateCart(payload: CartUpdatePayload): void {
    try {
      if (!this.initialized || !this.transport || this.consent !== "granted") return;
      const summary = summarizeCart(payload.items);
      this.transport.sendBeaconOrFetch("/carts", {
        visitor_id: this.visitorId,
        session_id: this.sessionId,
        cart_id: payload.cart_id,
        items: payload.items,
        item_count: summary.item_count,
        cart_value: summary.cart_value,
        currency: payload.currency ?? "INR",
        status: summary.item_count > 0 ? "active" : "cleared",
      });
      this.track("cart_updated", {
        cart_id: payload.cart_id,
        item_count: summary.item_count,
        cart_value: summary.cart_value,
      });
    } catch {
      // Ignore
    }
  }

  public checkoutStarted(input: CheckoutStepInput): void {
    this.sendCheckoutUpdate({ ...input, step: input.step || "started", status: "in_progress" });
    this.track("checkout_started", { cart_id: input.cart_id }, { value: input.cart_value });
  }

  public checkoutStep(input: CheckoutStepInput): void {
    this.sendCheckoutUpdate(input);
    this.track("checkout_step_completed", {
      cart_id: input.cart_id,
      step: input.step,
      status: input.status ?? "in_progress",
    }, { value: input.cart_value });
  }

  public checkoutCompleted(input: CheckoutStepInput): void {
    this.sendCheckoutUpdate({
      ...input,
      step: input.step || "payment_submitted",
      status: "payment_attempted",
    });
    this.track("checkout_payment_submitted", {
      cart_id: input.cart_id,
      order_id: input.order_id,
    }, { value: input.cart_value });
  }

  public flush(useBeacon = false): void {
    try {
      if (!this.initialized || !this.transport || this.consent !== "granted") return;

      if (this.queue.length > 0) {
        const batch = this.queue.splice(0, 50);
        this.transport.sendBeaconOrFetch(
          "/events",
          {
            site_id: this.config?.siteId,
            session: {
              visitor_id: this.visitorId,
              session_id: this.sessionId,
              entry_page:
                typeof window !== "undefined"
                  ? window.location.pathname + window.location.search
                  : undefined,
              ...this.traffic,
              consent_status: this.consent,
            },
            events: batch,
          },
          useBeacon
        );
      }

      if (this.replayQueue.length > 0) {
        const replayBatch = this.replayQueue.splice(0, 50);
        this.transport.sendBeaconOrFetch(
          "/replay",
          {
            visitor_id: this.visitorId,
            session_id: this.sessionId,
            events: replayBatch,
          },
          useBeacon
        );
      }
    } catch {
      // Ignore
    }
  }

  public destroy(): void {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
      this.flushTimer = null;
    }
    this.cleanupPageTracking?.();
    this.cleanupReplayTracking?.();
    this.initialized = false;
  }

  private sendSessionHeartbeat(useBeacon = false): void {
    try {
      if (!this.initialized || !this.transport || this.consent !== "granted") return;
      const currentPage =
        typeof window !== "undefined" ? window.location.pathname + window.location.search : undefined;
      this.transport.sendBeaconOrFetch(
        "/sessions",
        {
          visitor_id: this.visitorId,
          session_id: this.sessionId,
          current_page: currentPage,
          last_activity_at: new Date().toISOString(),
          consent_status: this.consent,
        },
        useBeacon
      );
    } catch {
      // Ignore
    }
  }

  private sendCheckoutUpdate(input: CheckoutStepInput): void {
    try {
      if (!this.initialized || !this.transport || this.consent !== "granted") return;
      this.transport.sendBeaconOrFetch("/checkout", {
        visitor_id: this.visitorId,
        session_id: this.sessionId,
        cart_id: input.cart_id,
        checkout_step: input.step,
        checkout_status: input.status ?? "in_progress",
        cart_value: input.cart_value,
        order_id: input.order_id,
      });
    } catch {
      // Ignore
    }
  }

  private enqueueEvent(evt: BehaviourEventPayload): void {
    if (this.recentEventIds.has(evt.event_id)) return;
    this.recentEventIds.add(evt.event_id);
    if (this.recentEventIds.size > 500) {
      this.recentEventIds.clear();
    }
    this.queue.push(evt);
    if (this.queue.length >= 10) {
      this.flush(false);
    }
  }

  private attachReplayListeners(): void {
    if (typeof window === "undefined") return;

    const handleClick = (e: MouseEvent) => {
      try {
        if (this.consent !== "granted") return;
        const target = e.target as Element | null;
        if (isSensitiveElement(target)) return;
        const selector = target
          ? `${target.tagName.toLowerCase()}${target.id ? `#${target.id}` : ""}`
          : undefined;
        const safeLabel = this.classifySafeClickLabel(target);
        this.replayQueue.push({
          event_type: "click",
          page_url: window.location.pathname + window.location.search,
          x: Math.round(e.clientX),
          y: Math.round(e.clientY + window.scrollY),
          viewport_width: window.innerWidth,
          viewport_height: window.innerHeight,
          target_selector: selector,
          payload: {
            element_label: safeLabel.label,
            element_category: safeLabel.category,
          },
          occurred_at: new Date().toISOString(),
        });
      } catch {
        // Ignore
      }
    };

    const handleInput = (e: Event) => {
      try {
        if (this.consent !== "granted") return;
        const target = e.target as Element | null;
        const masked = isSensitiveElement(target);
        this.replayQueue.push({
          event_type: "input_masked",
          page_url: window.location.pathname + window.location.search,
          target_selector: target ? target.tagName.toLowerCase() : undefined,
          payload: { masked: true, sensitive: masked },
          occurred_at: new Date().toISOString(),
        });
      } catch {
        // Ignore
      }
    };

    document.addEventListener("click", handleClick, { passive: true });
    document.addEventListener("change", handleInput, { passive: true });

    this.cleanupReplayTracking = () => {
      document.removeEventListener("click", handleClick);
      document.removeEventListener("change", handleInput);
    };
  }

  private classifySafeClickLabel(target: Element | null): { label: string; category: string } {
    if (!target) return { label: "Page Interaction", category: "Other" };
    const explicit = target.getAttribute("data-bm-label");
    if (explicit) return { label: explicit.slice(0, 64), category: "Tracked Element" };

    const tag = target.tagName.toLowerCase();
    const hint = `${target.getAttribute("aria-label") || ""} ${target.id || ""} ${typeof target.className === "string" ? target.className : ""}`.toLowerCase();

    if (/add.?to.?cart|buy.?now/.test(hint)) {
      return { label: "Add to Cart", category: "Cart" };
    }
    if (/checkout|pay|proceed/.test(hint)) {
      return { label: "Checkout", category: "Checkout" };
    }
    if (/search/.test(hint)) {
      return { label: "Search", category: "Search" };
    }
    if (/categor/.test(hint)) {
      return { label: "Category", category: "Category" };
    }
    if (tag === "img" || /product.?img|gallery|thumb/.test(hint)) {
      return { label: "Product Image", category: "Product" };
    }
    if (tag === "nav" || tag === "a" || /nav|menu|header|footer/.test(hint)) {
      return { label: "Navigation", category: "Navigation" };
    }
    if (/price|spec|detail|desc/.test(hint)) {
      return { label: "Product Details", category: "Product" };
    }
    return { label: tag === "button" ? "Action Button" : "Interactive Element", category: "UI Action" };
  }
}

export const BuildmoreAnalytics = new BuildmoreAnalyticsClient();

if (typeof window !== "undefined") {
  (window as unknown as { BuildmoreAnalytics?: BuildmoreAnalyticsClient }).BuildmoreAnalytics =
    BuildmoreAnalytics;
}

export type { CartItemInput, CartUpdatePayload } from "./cart-tracking";
export type { CheckoutStepInput } from "./checkout-tracking";
export type { TrackingConsent } from "./privacy";
