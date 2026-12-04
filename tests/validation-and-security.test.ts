import test from "node:test";
import assert from "node:assert/strict";
import {
  ingestEventsRequestSchema,
  orderSyncInputSchema,
  sanitizeProperties,
} from "../src/lib/validation/schemas";
import { checkRateLimit } from "../src/lib/security/rate-limit";
import { isOriginAllowed } from "../src/lib/security/cors";

test("sanitizeProperties strips passwords, OTPs, card details, and addresses", () => {
  const input = {
    category: "Cement",
    brand: "UltraTech",
    password: "secret",
    otp_code: "123456",
    card_number: "4111111111111111",
    cvv: "999",
    shipping_address: "123 Main St",
    nested: {
      upi_pin: "1234",
      grade: "OPC 53",
    },
  };

  const cleaned = sanitizeProperties(input);
  assert.equal(cleaned.category, "Cement");
  assert.equal(cleaned.brand, "UltraTech");
  assert.equal("password" in cleaned, false);
  assert.equal("otp_code" in cleaned, false);
  assert.equal("card_number" in cleaned, false);
  assert.equal("cvv" in cleaned, false);
  assert.equal("shipping_address" in cleaned, false);
  assert.deepEqual(cleaned.nested, { grade: "OPC 53" });
});

test("ingestEventsRequestSchema validates valid event batches and rejects empty batches", () => {
  const valid = ingestEventsRequestSchema.safeParse({
    site_id: "buildmore",
    events: [
      {
        event_id: "evt_123456",
        visitor_id: "vis_123456",
        session_id: "ses_123456",
        event_name: "page_view",
        page_url: "/cement/ultratech-50kg",
      },
    ],
  });
  assert.equal(valid.success, true);

  const invalid = ingestEventsRequestSchema.safeParse({ events: [] });
  assert.equal(invalid.success, false);
});

test("orderSyncInputSchema validates confirmed order payload", () => {
  const res = orderSyncInputSchema.safeParse({
    external_order_id: "ORD-9001",
    customer_id: "firebase_uid_abc",
    visitor_id: "vis_123456",
    session_id: "ses_123456",
    order_value: 14500,
    currency: "INR",
    payment_status: "paid",
    order_status: "confirmed",
    products: [
      {
        product_id: "cem-01",
        product_name: "UltraTech Cement 50kg",
        quantity: 30,
        price: 450,
      },
    ],
  });
  assert.equal(res.success, true);
});

test("checkRateLimit enforces window cap", () => {
  const key = `test-key-${Date.now()}`;
  const r1 = checkRateLimit(key, 2, 60_000);
  const r2 = checkRateLimit(key, 2, 60_000);
  const r3 = checkRateLimit(key, 2, 60_000);

  assert.equal(r1.allowed, true);
  assert.equal(r2.allowed, true);
  assert.equal(r3.allowed, false);
  assert.equal(r3.remaining, 0);
});

test("isOriginAllowed checks configured origins", () => {
  process.env.ALLOWED_ORIGINS = "https://buildmore.in,http://localhost:5173";
  assert.equal(isOriginAllowed("https://buildmore.in"), true);
  assert.equal(isOriginAllowed("https://evil.example.com"), false);
  assert.equal(isOriginAllowed(null), true);
});
