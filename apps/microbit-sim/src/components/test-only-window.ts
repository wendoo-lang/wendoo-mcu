/** Stands in for the size of the window and for an on-screen keyboard over it, for specs that mount components in Node. */

/** What a page reads of the window's size. */
export interface StandInWindow {
  /** Give the window another size, as turning a phone does. */
  resize(width: number, height: number): void;
  /** Cover `height` pixels at its bottom with an on-screen keyboard, or none with 0. */
  coverByKeyboard(height: number): void;
}

/** Give the present window a size, and the media queries `(width >= N)` and `(height < N)`, in pixels, joined by "and". */
export function openStandInWindow(width: number, height: number): StandInWindow {
  const changed = new Set<() => void>();
  const viewport = Object.assign(new EventTarget(), { height, offsetTop: 0, scale: 1 });
  let covered = 0;
  const page = Object.assign(globalThis.window, { innerWidth: width, innerHeight: height, visualViewport: viewport });
  const matches = (query: string) =>
    query.split(" and ").every((part) => {
      const [, side, relation, limit] = part.match(/^\((width|height) (>=|<) (\d+)px\)$/) ?? [];
      if (!side) {
        return false;
      }
      const size = side === "width" ? page.innerWidth : page.innerHeight;
      return relation === ">=" ? size >= Number(limit) : size < Number(limit);
    });
  Object.assign(page, {
    matchMedia: (query: string) => ({
      get matches() {
        return matches(query);
      },
      addEventListener: (_type: string, listener: () => void) => changed.add(listener),
      removeEventListener: (_type: string, listener: () => void) => changed.delete(listener),
    }),
  });
  const settle = () => {
    viewport.height = page.innerHeight - covered;
    viewport.dispatchEvent(new Event("resize"));
  };
  return {
    resize(nextWidth, nextHeight) {
      Object.assign(page, { innerWidth: nextWidth, innerHeight: nextHeight });
      settle();
      for (const listener of [...changed]) {
        listener();
      }
    },
    coverByKeyboard(nextCovered) {
      covered = nextCovered;
      settle();
    },
  };
}
