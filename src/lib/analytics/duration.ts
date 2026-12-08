export const MIN_VALID_TIMESTAMP_MS = Date.UTC(2024, 0, 1);
export const MAX_SESSION_DURATION_SECONDS = 30 * 24 * 60 * 60; // 30 days
const ACTIVE_SESSION_WINDOW_MS = 5 * 60 * 1000;
const FUTURE_CLOCK_SKEW_MS = 5 * 60 * 1000;

/**
 * Parse an ISO timestamp, epoch milliseconds, or epoch seconds into epoch milliseconds.
 * Returns null if missing, unparseable, or before MIN_VALID_TIMESTAMP_MS (e.g. broken 2002 device clock).
 */
export function parseValidTimestampMs(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;

  let ms: number;
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value <= 0) return null;
    // Heuristic: < 1e12 is epoch seconds, >= 1e12 is epoch milliseconds
    ms = value < 1_000_000_000_000 ? value * 1000 : value;
  } else {
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (/^\d+$/.test(trimmed)) {
      const num = Number(trimmed);
      ms = num < 1_000_000_000_000 ? num * 1000 : num;
    } else {
      ms = Date.parse(trimmed);
    }
  }

  if (!Number.isFinite(ms) || ms < MIN_VALID_TIMESTAMP_MS) {
    return null;
  }
  return ms;
}

/**
 * Clamp client-provided occurred_at timestamps so broken device clocks (e.g. year 2002)
 * never corrupt session start times or durations.
 */
export function sanitizeEventTimestamp(
  rawIso: string | undefined | null,
  serverNowIso: string
): string {
  const serverMs = Date.parse(serverNowIso);
  const parsedMs = parseValidTimestampMs(rawIso);
  if (parsedMs === null || parsedMs > serverMs + FUTURE_CLOCK_SKEW_MS) {
    return serverNowIso;
  }
  return new Date(parsedMs).toISOString();
}

/**
 * Calculate session duration in seconds from start and end/activity timestamps.
 * - Uses endedAt if present, otherwise lastActivityAt.
 * - For currently active incomplete sessions (no endedAt, lastActivity within 5m),
 *   uses nowMs if lastActivityAt equals startedAt so live elapsed time is shown.
 * - Returns null if start time is invalid or duration exceeds MAX_SESSION_DURATION_SECONDS.
 */
export function calculateSessionDurationSeconds(input: {
  startedAt?: string | number | null;
  lastActivityAt?: string | number | null;
  endedAt?: string | number | null;
  nowMs?: number;
}): number | null {
  const startMs = parseValidTimestampMs(input.startedAt);
  if (startMs === null) return null;

  const nowMs = input.nowMs ?? Date.now();
  const endedMs = parseValidTimestampMs(input.endedAt);
  const lastMs = parseValidTimestampMs(input.lastActivityAt);

  let effectiveEndMs: number | null = endedMs ?? lastMs;

  // If session is incomplete and active within the last 5 minutes, allow live elapsed calculation
  if (endedMs === null) {
    const refMs = lastMs ?? startMs;
    if (nowMs >= refMs && nowMs - refMs <= ACTIVE_SESSION_WINDOW_MS) {
      effectiveEndMs = Math.max(refMs, nowMs);
    }
  }

  if (effectiveEndMs === null) return null;

  const diffSec = Math.max(0, Math.floor((effectiveEndMs - startMs) / 1000));
  if (diffSec > MAX_SESSION_DURATION_SECONDS) {
    return null;
  }
  return diffSec;
}

/**
 * Format duration seconds into a compact human-readable string:
 * - < 1 min: 45s
 * - Minutes: 12m 30s
 * - Hours: 3h 25m
 * - Days: 2d 4h
 * - Invalid / null: —
 */
export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds < 0) {
    return "—";
  }

  const s = Math.round(seconds);
  if (s > MAX_SESSION_DURATION_SECONDS) {
    return "—";
  }

  if (s < 60) {
    return `${s}s`;
  }

  if (s < 3600) {
    const mins = Math.floor(s / 60);
    const remSec = s % 60;
    return `${mins}m ${remSec}s`;
  }

  if (s < 86400) {
    const hours = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    return `${hours}h ${mins}m`;
  }

  const days = Math.floor(s / 86400);
  const hours = Math.floor((s % 86400) / 3600);
  return `${days}d ${hours}h`;
}
