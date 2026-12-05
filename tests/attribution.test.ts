import test from "node:test";
import assert from "node:assert/strict";
import {
  cleanCampaignLabel,
  isInfrastructureDomain,
  normalizeTrafficSource,
} from "../src/lib/analytics/attribution";
import { maskPhoneNumber } from "../src/components/visitors/visitor-identity";

test("normalizeTrafficSource classifies Google Ads and Meta Ads only with valid paid attribution", () => {
  assert.equal(
    normalizeTrafficSource({ source: "google", medium: "cpc", campaign: "cement_q4" }),
    "Google Ads"
  );
  assert.equal(
    normalizeTrafficSource({ source: "direct", entryPage: "/cement?gclid=EAIaIQob" }),
    "Google Ads"
  );
  assert.equal(
    normalizeTrafficSource({ source: "google", medium: "organic" }),
    "Organic Search"
  );
  assert.equal(
    normalizeTrafficSource({ source: "facebook", medium: "paidsocial", campaign: "tiles_promo" }),
    "Meta Ads"
  );
  assert.equal(
    normalizeTrafficSource({ source: "facebook.com", medium: "referral" }),
    "Referral"
  );
  assert.equal(
    normalizeTrafficSource({ source: "an", medium: "paid", entryPage: "/?fbclid=PAY2x" }),
    "Meta Ads"
  );
  assert.equal(
    normalizeTrafficSource({ source: "wa", medium: "paid", entryPage: "/?fbclid=IwZX" }),
    "Meta Ads"
  );
});

test("normalizeTrafficSource filters out safeframe and ad-infra domains into Other", () => {
  assert.equal(
    isInfrastructureDomain("ac74472bf2c6515ef9b4c0dc458e11be.safeframe.googlesyndication.com"),
    true
  );
  assert.equal(
    normalizeTrafficSource({
      source: "ac74472bf2c6515ef9b4c0dc458e11be.safeframe.googlesyndication.com",
      medium: "referral",
    }),
    "Other"
  );
  assert.equal(
    normalizeTrafficSource({ source: "whatsapp", medium: "social" }),
    "WhatsApp"
  );
  assert.equal(normalizeTrafficSource({ source: "direct", medium: "none" }), "Direct");
});

test("cleanCampaignLabel preserves readable names and isolates numeric IDs", () => {
  assert.deepEqual(cleanCampaignLabel("monsoon_cement_sale"), {
    label: "monsoon_cement_sale",
    rawId: null,
  });
  assert.deepEqual(cleanCampaignLabel("20987654321"), {
    label: "Campaign #654321",
    rawId: "20987654321",
  });
});

test("maskPhoneNumber masks middle digits by default", () => {
  assert.equal(maskPhoneNumber("+919876543210"), "+91987••• ••3210");
});
