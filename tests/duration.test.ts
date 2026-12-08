import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateSessionDurationSeconds,
  formatDuration,
  sanitizeEventTimestamp,
} from "../src/lib/analytics/duration";

test("formatDuration formats seconds, minutes, hours, and days cleanly", () => {
  assert.equal(formatDuration(30), "30s");
  assert.equal(formatDuration(45), "45s");
  assert.equal(formatDuration(5 * 60), "5m 0s");
  assert.equal(formatDuration(12 * 60 + 30), "12m 30s");
  assert.equal(formatDuration(2 * 3600), "2h 0m");
  assert.equal(formatDuration(3 * 3600 + 25 * 60), "3h 25m");
  assert.equal(formatDuration(24 * 3600), "1d 0h");
  assert.equal(formatDuration(2 * 86400 + 4 * 3600), "2d 4h");
  assert.equal(formatDuration(15 * 86400 + 6 * 3600), "15d 6h");
  assert.equal(formatDuration(null), "—");
  assert.equal(formatDuration(undefined), "—");
  assert.equal(formatDuration(-5), "—");
  assert.equal(formatDuration(786844169), "—");
});

test("calculateSessionDurationSeconds handles active, completed, epoch, and corrupt timestamps", () => {
  // 30 seconds completed
  assert.equal(
    calculateSessionDurationSeconds({
      startedAt: "2026-12-08T10:00:00.000Z",
      lastActivityAt: "2026-12-08T10:00:30.000Z",
      nowMs: Date.parse("2026-12-08T12:00:00.000Z"),
    }),
    30
  );

  // Active incomplete session (within 5m of nowMs, lastActivityAt == startedAt)
  assert.equal(
    calculateSessionDurationSeconds({
      startedAt: "2026-12-08T10:00:00.000Z",
      lastActivityAt: "2026-12-08T10:00:00.000Z",
      nowMs: Date.parse("2026-12-08T10:02:15.000Z"),
    }),
    135
  );

  // Missing or corrupt 2002-01-01 start time -> null (renders as —)
  assert.equal(
    calculateSessionDurationSeconds({
      startedAt: "2002-01-01T10:23:01.011Z",
      lastActivityAt: "2026-12-08T10:12:30.586Z",
    }),
    null
  );
  assert.equal(
    calculateSessionDurationSeconds({
      startedAt: null,
      lastActivityAt: "2026-12-08T10:12:30.586Z",
    }),
    null
  );

  // Numeric epoch seconds vs milliseconds
  const startSec = Math.floor(Date.parse("2026-12-08T10:00:00.000Z") / 1000);
  const endMs = Date.parse("2026-12-08T12:00:00.000Z");
  assert.equal(
    calculateSessionDurationSeconds({
      startedAt: startSec,
      endedAt: endMs,
    }),
    7200
  );
});

test("sanitizeEventTimestamp falls back to serverNowIso on broken or future client clocks", () => {
  const serverNow = "2026-12-08T10:00:00.000Z";
  assert.equal(sanitizeEventTimestamp("2002-01-01T10:23:01.011Z", serverNow), serverNow);
  assert.equal(sanitizeEventTimestamp("2030-01-01T00:00:00.000Z", serverNow), serverNow);
  assert.equal(
    sanitizeEventTimestamp("2026-12-08T09:59:30.000Z", serverNow),
    "2026-12-08T09:59:30.000Z"
  );
});
