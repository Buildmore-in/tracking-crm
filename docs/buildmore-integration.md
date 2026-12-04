# BuildMore.in Integration Guide

This guide explains how to integrate `@buildmore/behaviour-sdk` and verified order synchronization into the existing **BuildMore.in** (React + TypeScript + Vite + Firebase) application without modifying Firebase schemas or blocking storefront UX.

## 1. Load & Initialize the SDK

Add the script tag to `index.html` on BuildMore.in:

```html
<script
  src="https://YOUR-CRM-DEPLOYMENT-URL.vercel.app/tracker.js"
  defer
></script>
```

Initialize once in your root `src/main.tsx` or `App.tsx`:

```ts
window.BuildmoreAnalytics?.init({
  siteId: "buildmore",
  apiUrl: "https://YOUR-CRM-DEPLOYMENT-URL.vercel.app/api",
  debug: false,
});
```

## 2. Firebase Customer Identity Verification

Inside your Firebase `onAuthStateChanged` listener on BuildMore.in:

```ts
import { onAuthStateChanged } from "firebase/auth";

onAuthStateChanged(auth, async (user) => {
  if (user) {
    const idToken = await user.getIdToken();
    window.BuildmoreAnalytics?.identify(idToken);
  } else {
    window.BuildmoreAnalytics?.resetIdentity();
  }
});
```

> **Security**: Never send a raw `firebase_uid` from the browser. The CRM backend verifies `idToken` via `firebase-admin` before linking the customer and stitching prior anonymous sessions.

## 3. Product, Cart & Checkout Tracking

```ts
// Product viewed
window.BuildmoreAnalytics?.track(
  "product_viewed",
  {},
  {
    product_id: product.id,
    product_name: product.name,
    category: product.category,
    brand: product.brand,
    value: product.price,
  }
);

// Add to cart & sync snapshot
window.BuildmoreAnalytics?.addToCart({
  cart_id: cartId,
  product_id: item.id,
  product_name: item.name,
  category: item.category,
  brand: item.brand,
  quantity: item.quantity,
  price: item.price,
});
window.BuildmoreAnalytics?.updateCart({ cart_id: cartId, items });

// Checkout steps
window.BuildmoreAnalytics?.checkoutStarted({
  cart_id: cartId,
  step: "started",
  cart_value: total,
});
```

## 4. Verified Backend Order Synchronization

From your trusted BuildMore order confirmation backend / Cloud Function (never from the browser alone):

```ts
await fetch("https://YOUR-CRM-DEPLOYMENT-URL.vercel.app/api/orders/sync", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "X-BuildMore-Webhook-Secret": process.env.CRM_ORDER_SYNC_SECRET!,
  },
  body: JSON.stringify({
    external_order_id: order.id,
    customer_id: order.firebaseUid,
    visitor_id: order.visitorId,
    session_id: order.sessionId,
    cart_id: order.cartId,
    order_value: order.totalAmount,
    currency: "INR",
    payment_status: "paid",
    order_status: "confirmed",
    products: order.items,
  }),
});
```
