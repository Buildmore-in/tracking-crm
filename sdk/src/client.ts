export interface TransportOptions {
  apiUrl: string;
  siteId: string;
  debug?: boolean;
}

export class SdkTransport {
  private readonly apiUrl: string;
  private readonly siteId: string;
  private readonly debug: boolean;

  constructor(options: TransportOptions) {
    this.apiUrl = options.apiUrl.replace(/\/+$/, "");
    this.siteId = options.siteId;
    this.debug = Boolean(options.debug);
  }

  public log(...args: unknown[]): void {
    if (this.debug && typeof console !== "undefined") {
      console.debug("[BuildMoreSDK]", ...args);
    }
  }

  public sendBeaconOrFetch(path: string, payload: unknown, useBeacon = false): void {
    try {
      const url = `${this.apiUrl}${path}`;
      const body = JSON.stringify(payload);

      if (useBeacon && typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
        const blob = new Blob([body], { type: "application/json" });
        const queued = navigator.sendBeacon(url, blob);
        if (queued) return;
      }

      void this.postWithRetry(url, body, 0);
    } catch (err) {
      this.log("Non-blocking transport error:", err);
    }
  }

  private async postWithRetry(url: string, body: string, attempt: number): Promise<void> {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-BuildMore-Site-Id": this.siteId,
        },
        body,
        keepalive: true,
        credentials: "omit",
      });

      if (!response.ok && response.status >= 500 && attempt < 2) {
        const delayMs = 400 * Math.pow(2, attempt);
        setTimeout(() => {
          void this.postWithRetry(url, body, attempt + 1);
        }, delayMs);
      }
    } catch (err) {
      this.log("Network error (retrying if eligible):", err);
      if (attempt < 2) {
        const delayMs = 400 * Math.pow(2, attempt);
        setTimeout(() => {
          void this.postWithRetry(url, body, attempt + 1);
        }, delayMs);
      }
    }
  }
}
