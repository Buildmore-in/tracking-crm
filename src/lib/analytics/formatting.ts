const NAMED_ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
};

const STATIC_ROUTE_LABELS: Record<string, string> = {
  "/": "Home Page",
  "/categories": "Categories",
  "/account": "My Account",
  "/my-account": "My Account",
  "/profile": "My Account",
  "/cart": "Shopping Cart",
  "/checkout": "Checkout",
  "/orders": "Orders",
  "/search": "Search",
  "/login": "Sign In",
  "/signin": "Sign In",
  "/register": "Create Account",
  "/wishlist": "Wishlist",
  "/contact": "Contact Us",
  "/about": "About Us",
};

export function decodeHtmlEntities(input: string): string {
  return input.replace(
    /&(amp|lt|gt|quot|apos|nbsp);|&#(\d+);|&#x([0-9a-fA-F]+);/g,
    (match, named, dec, hex) => {
      if (named) {
        return NAMED_ENTITIES[`&${named};`] ?? match;
      }
      const codePoint = dec ? Number.parseInt(dec, 10) : Number.parseInt(hex, 16);
      if (!Number.isFinite(codePoint) || codePoint <= 0 || codePoint > 0x10ffff) {
        return match;
      }
      return String.fromCodePoint(codePoint);
    }
  );
}

export function cleanText(value: string | null | undefined): string {
  if (!value) return "";
  return decodeHtmlEntities(value).replace(/\s+/g, " ").trim();
}

export function safeDecodeSegment(segment: string): string {
  if (!segment) return "";
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export function formatSlugToTitle(slug: string): string {
  const decoded = cleanText(safeDecodeSegment(slug));
  if (!decoded) return "";
  return decoded
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function extractPathname(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return "/";
  try {
    if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
      return new URL(trimmed).pathname || "/";
    }
    const withoutQuery = trimmed.split("?")[0]?.split("#")[0] || "/";
    return withoutQuery.startsWith("/") ? withoutQuery : `/${withoutQuery}`;
  } catch {
    return trimmed.split("?")[0]?.split("#")[0] || "/";
  }
}

export function formatPageLabel(
  rawUrl: string | null | undefined,
  options?: {
    pageTitle?: string | null;
    productName?: string | null;
    category?: string | null;
  }
): string {
  if (!rawUrl || !rawUrl.trim()) {
    if (options?.productName) return cleanText(options.productName);
    if (options?.category) return cleanText(options.category);
    return "Home Page";
  }

  const pathname = extractPathname(rawUrl);
  const normalizedPath = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  const lowerPath = normalizedPath.toLowerCase();

  if (STATIC_ROUTE_LABELS[lowerPath]) {
    return STATIC_ROUTE_LABELS[lowerPath];
  }

  const segments = normalizedPath.split("/").filter(Boolean);
  if (segments.length === 0) {
    return "Home Page";
  }

  // Category routes: /c/<category>/<subcategory>
  if (segments[0].toLowerCase() === "c" && segments.length >= 2) {
    const categoryParts = segments.slice(1).map((seg) => formatSlugToTitle(seg)).filter(Boolean);
    if (categoryParts.length > 0) {
      return categoryParts.join(" → ");
    }
  }

  // Product routes: /p/<product-slug>
  if (segments[0].toLowerCase() === "p" && segments.length >= 2) {
    if (options?.productName) {
      return cleanText(options.productName);
    }
    if (options?.pageTitle) {
      const cleanedTitle = cleanText(options.pageTitle).replace(/\s*\|\s*BuildMore.*$/i, "").trim();
      if (cleanedTitle) return cleanedTitle;
    }
    return formatSlugToTitle(segments.slice(1).join(" "));
  }

  if (options?.productName) {
    return cleanText(options.productName);
  }

  const formattedSegments = segments.map((seg) => formatSlugToTitle(seg)).filter(Boolean);
  return formattedSegments.join(" → ") || "Home Page";
}

export function formatEventLabel(
  eventName: string,
  options?: {
    pageUrl?: string | null;
    pageTitle?: string | null;
    productName?: string | null;
    category?: string | null;
  }
): string {
  const pageLabel = options?.pageUrl
    ? formatPageLabel(options.pageUrl, {
        pageTitle: options.pageTitle,
        productName: options.productName,
        category: options.category,
      })
    : null;

  switch (eventName) {
    case "session_started":
      return "Session Started";
    case "session_ended":
      return "Session Ended";
    case "browsing":
      return pageLabel ? `Viewing ${pageLabel}` : "Browsing";
    case "page_view":
      return pageLabel ? `Viewed ${pageLabel}` : "Viewed Page";
    case "category_selected":
    case "category_viewed":
      return options?.category
        ? `Viewed ${cleanText(options.category)}`
        : pageLabel
          ? `Viewed ${pageLabel}`
          : "Viewed Category";
    case "product_viewed":
      return options?.productName
        ? `Viewed ${cleanText(options.productName)}`
        : pageLabel
          ? `Viewed ${pageLabel}`
          : "Viewed Product";
    case "product_searched":
      return "Searched Products";
    case "add_to_cart":
      return options?.productName
        ? `Added ${cleanText(options.productName)} to Cart`
        : "Added Product to Cart";
    case "remove_from_cart":
      return options?.productName
        ? `Removed ${cleanText(options.productName)} from Cart`
        : "Removed Product from Cart";
    case "cart_updated":
      return "Updated Shopping Cart";
    case "checkout_started":
      return "Checkout Started";
    case "checkout_step_completed":
      return "Completed Checkout Step";
    case "checkout_payment_submitted":
      return "Payment Attempted";
    case "order_confirmed":
      return "Purchase Completed";
    case "authenticated":
      return "Customer Signed In";
    case "scroll_depth":
      return "Scrolled Page";
    default:
      if (eventName.startsWith("checkout:")) {
        return `Checkout: ${formatSlugToTitle(eventName.slice("checkout:".length))}`;
      }
      return formatSlugToTitle(eventName);
  }
}

export function formatSourceLabel(
  source: string | null | undefined,
  maxLength = 30
): string {
  const trimmed = (source ?? "").trim();
  if (!trimmed) return "direct";
  if (trimmed.length <= maxLength) return trimmed;

  if (!trimmed.includes("/") && !trimmed.includes(" ")) {
    const parts = trimmed.split(".").filter(Boolean);
    if (parts.length >= 3) {
      const rootDomain = parts.slice(-2).join(".");
      const candidate = `${trimmed.slice(0, 6)}...${rootDomain}`;
      if (candidate.length <= maxLength + 4) {
        return candidate;
      }
    }
  }

  const headLen = Math.max(6, Math.floor((maxLength - 3) * 0.45));
  const tailLen = Math.max(6, maxLength - 3 - headLen);
  return `${trimmed.slice(0, headLen)}...${trimmed.slice(-tailLen)}`;
}
