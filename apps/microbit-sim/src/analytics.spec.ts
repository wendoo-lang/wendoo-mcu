/**
 * Pins when the app loads its analytics tracker, against a stood-in page:
 * `window` and `document` are installed on `globalThis` for the test and
 * removed after it, with the telemetry-disabled global.
 */

import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { TELEMETRY_DISABLED_GLOBAL } from "@wendoo/bridge-app";
import { loadAnalytics } from "./analytics";

const globals = globalThis as Record<string, unknown>;

/** Load analytics on a stood-in page served from a deployed host, and return how many elements it injected. */
function injectedCount(): number {
  let injected = 0;
  globals.window = { location: { hostname: "microbit.example" } };
  globals.document = {
    createElement: () => ({ dataset: {} }),
    head: { appendChild: () => injected++ },
  };
  loadAnalytics();
  return injected;
}

afterEach(() => {
  delete globals.window;
  delete globals.document;
  delete globals[TELEMETRY_DISABLED_GLOBAL];
});

test("the tracker loads on a deployed host unless the host set the telemetry-disabled global", () => {
  assert.equal(injectedCount(), 1);
  globals[TELEMETRY_DISABLED_GLOBAL] = true;
  assert.equal(injectedCount(), 0);
});
