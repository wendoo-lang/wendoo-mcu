import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { name as appName } from "../../package.json";
import { DEFAULT_APP_SETTINGS, loadAppSettings, normalizeAppSettings, persistAppSettings } from "./app-settings";

const STORAGE_KEY = `${appName}:app-settings`;

/** Installs a `localStorage` backed by a live map and returns a restore function. */
function installLocalStorage(): () => void {
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const entries = new Map<string, string>();
  const storage: Storage = {
    get length(): number {
      return entries.size;
    },
    clear: () => entries.clear(),
    getItem: (key) => entries.get(key) ?? null,
    key: (index) => [...entries.keys()][index] ?? null,
    removeItem: (key) => {
      entries.delete(key);
    },
    setItem: (key, value) => {
      entries.set(key, value);
    },
  };
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  return () => {
    if (original) {
      Object.defineProperty(globalThis, "localStorage", original);
      return;
    }
    Reflect.deleteProperty(globalThis, "localStorage");
  };
}

describe("app settings", () => {
  let restoreLocalStorage: () => void;

  beforeEach(() => {
    restoreLocalStorage = installLocalStorage();
  });

  afterEach(() => {
    restoreLocalStorage();
  });

  it("loads the defaults when nothing is stored", () => {
    assert.deepEqual(loadAppSettings(), DEFAULT_APP_SETTINGS);
  });

  it("migrates stored legacy default addresses to the current defaults", () => {
    for (const legacyBridge of ["vscode-bridge.wendoo-lang.org", "vscode-bridge.mindcraft-lang.org"]) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ vscodeBridgeUrl: legacyBridge }));
      const loaded = loadAppSettings();
      assert.equal(loaded.vscodeBridgeUrl, DEFAULT_APP_SETTINGS.vscodeBridgeUrl, legacyBridge);
    }
  });

  it("round-trips a persisted address", () => {
    persistAppSettings({ ...DEFAULT_APP_SETTINGS, vscodeBridgeUrl: "localhost:8787" });
    assert.equal(loadAppSettings().vscodeBridgeUrl, "localhost:8787");
  });

  it("falls back to the defaults for empty and whitespace addresses", () => {
    for (const blank of ["", "   "]) {
      const normalized = normalizeAppSettings({
        ...DEFAULT_APP_SETTINGS,
        vscodeBridgeUrl: blank,
      });
      assert.equal(normalized.vscodeBridgeUrl, DEFAULT_APP_SETTINGS.vscodeBridgeUrl, blank);
    }
  });

  it("keeps a non-empty address as given", () => {
    const normalized = normalizeAppSettings({ ...DEFAULT_APP_SETTINGS, vscodeBridgeUrl: "localhost:8787" });
    assert.equal(normalized.vscodeBridgeUrl, "localhost:8787");
  });
});
