/** Stands in for the parts of a browser the app's store works with, for specs that run it in Node. */

import { IDBFactory } from "fake-indexeddb";

/** An empty `Storage` that keeps its entries in memory. */
export function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => {
      data.delete(key);
    },
    setItem: (key, value) => {
      data.set(key, String(value));
    },
  } as Storage;
}

/** The names of the web locks held in the browser {@link openBrowser} opened. Add one to hold it as another tab. */
export const heldLocks = new Set<string>();

/** The part of the Web Locks API that keeps a project to one tab: a request that does not wait. */
const locks = {
  async request(name: string, _options: unknown, use: (lock: object | null) => Promise<void>): Promise<void> {
    if (heldLocks.has(name)) {
      await use(null);
      return;
    }
    heldLocks.add(name);
    await use({});
    heldLocks.delete(name);
  },
};

/** The animation frames asked for and not cancelled in the browser {@link openBrowser} opened. None ever runs. */
export const waitingFrames = new Set<number>();
let lastFrame = 0;

function define(name: string, value: unknown): void {
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
}

/** Stand in for a page of this app at the address query `search`, in a browser that has stored nothing. */
export function openBrowser(search = ""): void {
  heldLocks.clear();
  waitingFrames.clear();
  define("indexedDB", new IDBFactory());
  define("localStorage", memoryStorage());
  define("sessionStorage", memoryStorage());
  define("navigator", { locks });
  define("window", Object.assign(new EventTarget(), { location: { search } }));
  define("requestAnimationFrame", () => {
    waitingFrames.add(++lastFrame);
    return lastFrame;
  });
  define("cancelAnimationFrame", (frame: number) => {
    waitingFrames.delete(frame);
  });
}
