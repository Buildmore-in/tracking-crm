import test from "node:test";
import assert from "node:assert/strict";
import {
  cleanText,
  decodeHtmlEntities,
  formatEventLabel,
  formatPageLabel,
  formatSourceLabel,
} from "../src/lib/analytics/formatting";

test("decodeHtmlEntities and cleanText decode entities once without double-decoding", () => {
  assert.equal(cleanText("Ruhe&#x20;Athos&#x20;One-Piece"), "Ruhe Athos One-Piece");
  assert.equal(cleanText("Pipes &amp; Fittings &quot;Pro&quot; &#39;A&#39;"), 'Pipes & Fittings "Pro" \'A\'');
  assert.equal(decodeHtmlEntities("&amp;amp;"), "&amp;");
});

test("formatPageLabel strips query strings and formats static, category, and product URLs", () => {
  assert.equal(
    formatPageLabel("/?gad_source=5&gad_campaignid=24591340006&gclid=EAIaIQobChMI"),
    "Home Page"
  );
  assert.equal(formatPageLabel("/c/sanitary%20ware/shower-panels"), "Sanitary Ware → Shower Panels");
  assert.equal(formatPageLabel("/c/electrical/lights%20led"), "Electrical → Lights Led");
  assert.equal(formatPageLabel("/categories"), "Categories");
  assert.equal(formatPageLabel("/account"), "My Account");
  assert.equal(formatPageLabel("/cart"), "Shopping Cart");
  assert.equal(formatPageLabel("/checkout"), "Checkout");
});

test("formatPageLabel prioritizes catalogue productName over URL slug", () => {
  assert.equal(
    formatPageLabel("/p/ruhe-athos-one-piece-western-toilet", {
      productName: "Ruhe&#x20;Athos&#x20;One-Piece Western Toilet",
    }),
    "Ruhe Athos One-Piece Western Toilet"
  );
  assert.equal(
    formatPageLabel("/p/ruhe-athos-one-piece-western-toilet"),
    "Ruhe Athos One Piece Western Toilet"
  );
});

test("formatEventLabel produces clean human-readable event labels", () => {
  assert.equal(formatEventLabel("session_started"), "Session Started");
  assert.equal(formatEventLabel("page_view", { pageUrl: "/?gclid=123" }), "Viewed Home Page");
  assert.equal(
    formatEventLabel("page_view", { pageUrl: "/c/sanitary%20ware/shower-panels" }),
    "Viewed Sanitary Ware → Shower Panels"
  );
  assert.equal(
    formatEventLabel("add_to_cart", { productName: "Ruhe&#x20;Athos Western Toilet" }),
    "Added Ruhe Athos Western Toilet to Cart"
  );
  assert.equal(formatEventLabel("checkout_started"), "Checkout Started");
  assert.equal(formatEventLabel("session_ended"), "Session Ended");
});

test("formatSourceLabel keeps short sources intact and shortens long domains", () => {
  assert.equal(formatSourceLabel(null), "direct");
  assert.equal(formatSourceLabel("direct"), "direct");
  assert.equal(formatSourceLabel("google"), "google");
  assert.equal(formatSourceLabel("facebook"), "facebook");
  assert.equal(formatSourceLabel("instagram"), "instagram");
  assert.equal(formatSourceLabel("youtube"), "youtube");
  assert.equal(
    formatSourceLabel("8ee8be5299f643183a61157030337747.safeframe.googlesyndication.com"),
    "8ee8be...googlesyndication.com"
  );
  assert.equal(
    formatSourceLabel("7b8c3372b1f88b44db1085f9908f4860.safeframe.googlesyndication.com"),
    "7b8c33...googlesyndication.com"
  );
});
