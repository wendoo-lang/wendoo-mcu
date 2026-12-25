import { TELEMETRY_DISABLED_GLOBAL } from "@wendoo/bridge-app";

/**
 * Whether the page reports analytics: its host is not local (localhost,
 * 127.0.0.1, or empty), and the host has not set the telemetry-disabled global.
 */
function isReportingPage(): boolean {
  const hostname = window.location.hostname;
  if (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "") return false;
  return (globalThis as Record<string, unknown>)[TELEMETRY_DISABLED_GLOBAL] !== true;
}

/**
 * Inject the umami analytics script. Does nothing on a local host, nor where the
 * embedding host has set the telemetry-disabled global, as the VS Code extension
 * does when its user has turned telemetry off. Carries no domain allowlist, so
 * every other host reports. Call once during startup.
 */
export function loadAnalytics(): void {
  if (!isReportingPage()) {
    return;
  }
  const script = document.createElement("script");
  script.defer = true;
  script.src = "https://cloud.umami.is/script.js";
  script.dataset.websiteId = "96ac2759-2a59-4b83-becf-7f16e85b1cb8";
  document.head.appendChild(script);
}
