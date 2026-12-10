export interface PageTrackerCallbacks {
  onPageView: (currentUrl: string, previousUrl?: string) => void;
  onScrollMilestone: (depth: number) => void;
  onHeartbeat?: () => void;
  onSessionEnd: () => void;
}

export function attachPageTracking(callbacks: PageTrackerCallbacks): () => void {
  if (typeof window === "undefined") {
    return () => { };
  }

  let lastUrl = window.location.pathname + window.location.search;
  let sessionEndedSent = false;
  const reportedMilestones = new Set<number>();

  const handleRouteChange = () => {
    try {
      const nextUrl = window.location.pathname + window.location.search;
      if (nextUrl !== lastUrl) {
        const prev = lastUrl;
        lastUrl = nextUrl;
        reportedMilestones.clear();
        callbacks.onPageView(nextUrl, prev);
      }
    } catch {
      // Never throw into host app
    }
  };

  const originalPushState = window.history.pushState.bind(window.history);
  const originalReplaceState = window.history.replaceState.bind(window.history);

  window.history.pushState = function (...args: Parameters<History["pushState"]>) {
    originalPushState(...args);
    handleRouteChange();
  };

  window.history.replaceState = function (...args: Parameters<History["replaceState"]>) {
    originalReplaceState(...args);
    // Only record replaceState if pathname itself changed (ignore query-param cleanup)
    const nextPath = window.location.pathname;
    const prevPath = lastUrl.split("?")[0] ?? lastUrl;
    if (nextPath !== prevPath) {
      handleRouteChange();
    } else {
      lastUrl = window.location.pathname + window.location.search;
    }
  };

  const handleScroll = () => {
    try {
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight <= 0) return;
      const pct = Math.min(100, Math.round((window.scrollY / docHeight) * 100));
      for (const milestone of [25, 50, 75, 100]) {
        if (pct >= milestone && !reportedMilestones.has(milestone)) {
          reportedMilestones.add(milestone);
          callbacks.onScrollMilestone(milestone);
        }
      }
    } catch {
      // Never throw
    }
  };

  const handlePageHide = () => {
    try {
      if (sessionEndedSent) return;
      sessionEndedSent = true;
      callbacks.onSessionEnd();
    } catch {
      // Never throw
    }
  };

  const handleVisibilityChange = () => {
    try {
      if (document.visibilityState === "hidden") {
        callbacks.onHeartbeat?.();
      }
    } catch {
      // Never throw
    }
  };

  const heartbeatTimer =
    typeof setInterval !== "undefined"
      ? setInterval(() => {
          try {
            if (typeof document === "undefined" || document.visibilityState === "visible") {
              callbacks.onHeartbeat?.();
            }
          } catch {
            // Never throw
          }
        }, 25_000)
      : null;

  window.addEventListener("popstate", handleRouteChange);
  window.addEventListener("scroll", handleScroll, { passive: true });
  window.addEventListener("pagehide", handlePageHide);
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", handleVisibilityChange);
  }

  return () => {
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    window.history.pushState = originalPushState;
    window.history.replaceState = originalReplaceState;
    window.removeEventListener("popstate", handleRouteChange);
    window.removeEventListener("scroll", handleScroll);
    window.removeEventListener("pagehide", handlePageHide);
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    }
  };
}
