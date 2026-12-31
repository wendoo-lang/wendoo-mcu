import { Plus } from "lucide-react";
import { Fragment, useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import type { BrainDeploy } from "@/services/brain-deploy";
import { newBrainName } from "@/services/project-microbits";
import { BrainFrame } from "./BrainFrame";
import { kFrameMeasures, layOutBoards, type PageArea } from "./boards-layout";
import { Mat } from "./Mat";

/** The room inside the element that is given the returned ref, without its scrollbar. Undefined until it is measured. */
function usePageArea() {
  const [area, setArea] = useState<PageArea | undefined>();
  const ref = useCallback((element: HTMLElement | null) => {
    if (!element) {
      return;
    }
    const observer = new ResizeObserver(() => {
      const { clientWidth: width, clientHeight: height } = element;
      // Drawn anew before the browser paints, so that no frame stands in a size that is past.
      flushSync(() =>
        setArea((current) => (current?.width === width && current.height === height ? current : { width, height }))
      );
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [area, ref] as const;
}

interface AllMicrobitsProps {
  deploy: BrainDeploy;
  /** Asked for a brain's rules, those of one just added among them. */
  onEditBrain: (brainId: string) => void;
  /** Asked for a micro:bit beside its brain. */
  onOpenMicrobit: (instanceId: string) => void;
}

/**
 * The view of all micro:bits: a frame for each brain with its micro:bits, all
 * live. Its heading takes the keyboard as it comes, and after a deletion.
 */
export function AllMicrobits({ deploy, onEditBrain, onOpenMicrobit }: AllMicrobitsProps) {
  const store = useMicrobitSimEnvironment();
  const brains = useSyncExternalStore(store.subscribeToBrains, store.getBrains);
  const instances = useSyncExternalStore(store.simulator.subscribeToInstances, store.simulator.getInstances);
  const [area, areaRef] = usePageArea();
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const focusHeading = () => headingRef.current?.focus({ preventScroll: true });
  useEffect(() => headingRef.current?.focus({ preventScroll: true }), []);

  // Set when one of the project's stored records could not be read. The list of
  // brains is then empty though the project has some, and every write of it refuses.
  const recordFailure = store.host.projectRecordFailure;
  const groups = brains.map((brain) => ({
    brain,
    microbits: instances.filter(({ brainId }) => brainId === brain.id),
  }));
  const layout =
    area &&
    layOutBoards(
      area,
      groups.map(({ microbits }) => microbits.length)
    );
  const addBrain = (
    <button
      type="button"
      data-testid="add-brain"
      disabled={recordFailure !== undefined}
      className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full border-2 border-dashed border-band-dash pr-4.5 pl-3.25 text-[0.9375rem] font-semibold transition-colors hover:bg-white/8 disabled:cursor-default disabled:opacity-50"
      onClick={async () => onEditBrain(await store.addBrain(newBrainName(brains.map(({ name }) => name))))}
    >
      <Plus aria-hidden="true" className="size-5" />
      Add brain
    </button>
  );
  const isEmpty = brains.length === 0 && !recordFailure;

  return (
    <main className="flex min-h-0 grow flex-col">
      <Mat aria-labelledby={headingId} className="grow">
        <div
          ref={areaRef}
          className="min-h-0 grow basis-0 overflow-x-hidden overflow-y-auto [scrollbar-gutter:stable]"
          style={layout && { padding: `${layout.padding.top}px ${layout.padding.side}px ${layout.padding.bottom}px` }}
        >
          <div
            className="flex items-center justify-between gap-3"
            style={{ height: kFrameMeasures.heading, marginBottom: kFrameMeasures.headingGap }}
          >
            <h2
              ref={headingRef}
              id={headingId}
              tabIndex={-1}
              className="min-w-0 truncate text-[1.3125rem] font-semibold outline-none"
            >
              All micro:bits
            </h2>
            {!isEmpty && addBrain}
          </div>
          {recordFailure && (
            <div
              role="alert"
              data-testid="brain-record-failure"
              className="mx-auto max-w-md space-y-1 rounded-lg border border-destructive/40 bg-panel p-3"
            >
              <p className="text-sm font-medium text-destructive-ink">
                Your saved project data could not be read, so your brains are hidden and cannot be changed. Reload the
                page to try again.
              </p>
              <p className="font-mono text-xs wrap-break-word text-muted-foreground">
                {recordFailure.code}: {recordFailure.message}
              </p>
            </div>
          )}
          {isEmpty && (
            <div data-testid="no-brains" className="flex flex-col items-center gap-4 px-6 pt-16 text-center">
              <p>Brains are programs for your micro:bits. Create one to get started.</p>
              {addBrain}
            </div>
          )}
          {layout && (
            <div className="flex flex-wrap items-start justify-center" style={{ columnGap: layout.gap }}>
              {groups.map(({ brain, microbits }, i) => {
                const place = layout.frames[i]!;
                return (
                  <Fragment key={brain.id}>
                    {place.startsLine && <span className="basis-full" style={{ height: layout.gap }} />}
                    <BrainFrame
                      brain={brain}
                      microbits={microbits}
                      place={place}
                      boardWidth={layout.boardWidth}
                      deploy={deploy}
                      onEdit={() => onEditBrain(brain.id)}
                      onOpenMicrobit={onOpenMicrobit}
                      onDeleted={focusHeading}
                    />
                  </Fragment>
                );
              })}
            </div>
          )}
        </div>
      </Mat>
    </main>
  );
}
