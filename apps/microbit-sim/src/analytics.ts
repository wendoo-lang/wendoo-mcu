import { TELEMETRY_DISABLED_GLOBAL } from "@wendoo/bridge-app";

/** Hostnames of a page served from this machine, which reports no analytics. */
const kLocalHostnames: ReadonlySet<string> = new Set(["localhost", "127.0.0.1", "[::1]", "0.0.0.0", ""]);

/**
 * Whether the page reports analytics: its host is not local (localhost, a
 * name ending in `.localhost`, 127.0.0.1, [::1], 0.0.0.0, or empty), and the
 * host has not set the telemetry-disabled global.
 */
function isReportingPage(): boolean {
  const hostname = window.location.hostname;
  if (kLocalHostnames.has(hostname) || hostname.endsWith(".localhost")) return false;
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
