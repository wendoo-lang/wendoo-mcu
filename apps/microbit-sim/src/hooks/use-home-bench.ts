import { type RefObject, useEffect, useState } from "react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import { type BenchProgram, HomeBench } from "@/services/home-bench";

/** The bench of the home screen: `starting` until it runs, and `failed` when it cannot. */
export type HomeBenchState = HomeBench | "starting" | "failed";

/**
 * Runs `program` on a {@link HomeBench} for as long as the caller is mounted.
 * It is made once `isPageReady` is true and that has been painted, and its time
 * stands still while `placeRef`'s element is out of view or the page is hidden.
 */
export function useHomeBench(
  program: BenchProgram,
  isPageReady: boolean,
  placeRef: RefObject<HTMLElement | null>
): HomeBenchState {
  const store = useMicrobitSimEnvironment();
  const [state, setState] = useState<HomeBenchState>("starting");

  useEffect(() => {
    const place = placeRef.current;
    if (!isPageReady || !place) {
      return;
    }
    let afterPaint: ReturnType<typeof setTimeout> | undefined;
    let stop = () => {};
    const start = () => {
      try {
        const bench = new HomeBench(store.env, store.activeDeviceProfile, program);
        const stopWatching = watchSeen(place, (isSeen) => bench.setRunning(isSeen));
        stop = () => {
          stopWatching();
          bench.dispose();
          setState("starting");
        };
        setState(bench);
      } catch (error) {
        console.warn("The micro:bit of the home screen could not start:", error);
        setState("failed");
      }
    };
    const frame = requestAnimationFrame(() => {
      afterPaint = setTimeout(start, 0);
    });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(afterPaint);
      stop();
    };
  }, [store, program, isPageReady, placeRef]);

  return state;
}

/** Tells `onChange` whether `element` is in view on a page that shows, now and at each change. Returns its end. */
function watchSeen(element: HTMLElement, onChange: (isSeen: boolean) => void): () => void {
  let isInView = false;
  const report = () => onChange(isInView && !document.hidden);
  const observer = new IntersectionObserver((entries) => {
    isInView = entries[entries.length - 1]!.isIntersecting;
    report();
  });
  observer.observe(element);
  document.addEventListener("visibilitychange", report);
  return () => {
    observer.disconnect();
    document.removeEventListener("visibilitychange", report);
  };
}
