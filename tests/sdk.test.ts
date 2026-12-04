import test from "node:test";
import assert from "node:assert/strict";
import { sanitizeSdkProperties } from "../sdk/src/privacy";
import { summarizeCart } from "../sdk/src/cart-tracking";
import { createBehaviourEvent } from "../sdk/src/events";
import { BuildmoreAnalytics } from "../sdk/src/index";

test("SDK privacy sanitizer strips sensitive keys", () => {
  const cleaned = sanitizeSdkProperties({
    product: "TMT Steel Bar",
    password: "123",
    cvv: "456",
    otp: "7890",
  });
  assert.deepEqual(cleaned, { product: "TMT Steel Bar" });
});

test("SDK cart summarizer calculates item count and value", () => {
  const summary = summarizeCart([
    { product_id: "p1", product_name: "Cement 50kg", quantity: 10, price: 420 },
    { product_id: "p2", product_name: "Steel 12mm", quantity: 5, price: 650 },
  ]);
  assert.equal(summary.item_count, 15);
  assert.equal(summary.cart_value, 7450);
});

test("SDK createBehaviourEvent generates unique event_id and strips sensitive props", () => {
  const evt1 = createBehaviourEvent({
    visitorId: "vis_test_1",
    sessionId: "ses_test_1",
    eventName: "add_to_cart",
    productId: "cem-1",
    properties: { otp: "9999", warehouse: "Mumbai" },
  });
  const evt2 = createBehaviourEvent({
    visitorId: "vis_test_1",
    sessionId: "ses_test_1",
    eventName: "add_to_cart",
    productId: "cem-1",
  });

  assert.notEqual(evt1.event_id, evt2.event_id);
  assert.deepEqual(evt1.event_properties, { warehouse: "Mumbai" });
});

test("SDK init, track, addToCart, and checkoutStarted never throw in non-DOM/offline env", () => {
  assert.doesNotThrow(() => {
    BuildmoreAnalytics.init({
      siteId: "buildmore",
      apiUrl: "http://127.0.0.1:0/api",
      debug: false,
      enableReplay: false,
    });
    BuildmoreAnalytics.addToCart({
      cart_id: "cart_1",
      product_id: "p1",
      product_name: "Cement",
      quantity: 2,
      price: 400,
    });
    BuildmoreAnalytics.checkoutStarted({
      cart_id: "cart_1",
      step: "started",
      cart_value: 800,
    });
    BuildmoreAnalytics.setConsent("denied");
    BuildmoreAnalytics.track("should_be_ignored");
    BuildmoreAnalytics.destroy();
  });
});
