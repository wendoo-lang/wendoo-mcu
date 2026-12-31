import { Popover, PopoverContent, PopoverTrigger } from "@wendoo/ui";
import { useSyncExternalStore } from "react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import type { BrainRecord } from "@/services/microbit-sim-environment-store";
import { BrainDiagnosticsList, BrainRuntimeFaultsList } from "../BrainDiagnostics";

/** How far below the mark its lists stand, in CSS pixels, so that they leave the button that it marks uncovered. */
const kListsOffset = 32;

/**
 * The mark of a brain with problems or runtime faults, at the upper right corner
 * of the positioned element around it: red where the brain is stopped, yellow
 * otherwise, and nothing where all is well. It opens the lists of them.
 */
export function ProblemMark({ brain: { id, name } }: { brain: BrainRecord }) {
  const store = useMicrobitSimEnvironment();
  useSyncExternalStore(store.subscribeToBrainDiagnostics, store.getBrainDiagnosticsRevision);
  useSyncExternalStore(store.simulator.subscribeToInstances, store.simulator.getInstances);
  useSyncExternalStore(store.subscribeToRuntimeFaults, store.getRuntimeFaultsRevision);
  const diagnostics = store.getBrainDiagnostics(id);
  const faults = store.getBrainRuntimeFaults(id);
  if (diagnostics.length === 0 && faults.length === 0) {
    return null;
  }
  const isStopped = store.isBrainStopped(id);
  const label = isStopped ? `Problems in ${name}, which is stopped` : `Problems in ${name}`;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-testid="brain-problems"
          data-stopped={isStopped}
          aria-label={label}
          title={label}
          className={`absolute -top-2.75 -right-2.5 inline-flex size-6 cursor-pointer items-center justify-center rounded-full text-[0.9375rem] font-bold text-warning-foreground ring-3 ring-band-frame before:absolute before:-top-2 before:-right-1 before:-bottom-0.5 before:-left-0.5 pointer-coarse:min-h-0 pointer-coarse:min-w-0 ${isStopped ? "bg-stopped" : "bg-warning"}`}
        >
          !
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={kListsOffset}
        collisionPadding={8}
        aria-label={label}
        className="w-104 max-w-[calc(100vw-1rem)] divide-y divide-border overflow-hidden rounded-[0.875rem] border-input p-0"
      >
        {diagnostics.length > 0 && <BrainDiagnosticsList diagnostics={diagnostics} />}
        {faults.length > 0 && <BrainRuntimeFaultsList faults={faults} />}
      </PopoverContent>
    </Popover>
  );
}
