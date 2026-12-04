import { NextResponse } from "next/server";

export function getAllowedOrigins(): string[] {
  const raw = process.env.ALLOWED_ORIGINS ?? "";
  return raw
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

export function isOriginAllowed(origin: string | null, extraOrigins: string[] = []): boolean {
  if (!origin) return true; // Same-origin or server-to-server requests without Origin header
  const allowed = new Set([...getAllowedOrigins(), ...extraOrigins]);
  if (allowed.size === 0) return false;
  return allowed.has(origin) || allowed.has("*");
}

export function buildCorsHeaders(origin: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-BuildMore-Site-Id",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };

  if (origin && isOriginAllowed(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }

  return headers;
}

export function corsPreflightResponse(request: Request): NextResponse {
  const origin = request.headers.get("origin");
  if (origin && !isOriginAllowed(origin)) {
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  }
  return new NextResponse(null, { status: 204, headers: buildCorsHeaders(origin) });
}
