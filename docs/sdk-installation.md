# SDK Installation Guide

> **Note:** The `@buildmore/behaviour-sdk` implementation and browser bundle (`tracker.js`) will be built in **Phase 3**. Do not modify `BuildMore.in` until Phase 3 and Phase 8 integration guides are verified.

## Script Tag Installation (Planned for Phase 3)

```html
<script
  src="https://YOUR-CRM-DEPLOYMENT-URL.vercel.app/tracker.js"
  defer
></script>
```

## Initialization (Planned for Phase 3)

```ts
BuildmoreAnalytics.init({
  siteId: "buildmore",
  apiUrl: "https://YOUR-CRM-DEPLOYMENT-URL.vercel.app/api",
  debug: false,
});
```
