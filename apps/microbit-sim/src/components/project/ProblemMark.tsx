import { useSyncExternalStore } from "react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";

/** How a brain fares: `stopped` runs on none of its micro:bits, and `warned` runs with a problem. */
type BrainTrouble = "stopped" | "warned";

/** What troubles the brain `brainId` now, or undefined where all is well. A runtime fault counts where the project has the console that lists it. */
export function useBrainTrouble(brainId: string): BrainTrouble | undefined {
  const store = useMicrobitSimEnvironment();
  useSyncExternalStore(store.subscribeToBrainDiagnostics, store.getBrainDiagnosticsRevision);
  useSyncExternalStore(store.subscribeToRuntimeFaults, store.getRuntimeFaultsRevision);
  const hasConsole = useSyncExternalStore(store.subscribeToHasTypeScript, store.getHasTypeScript);
  const isStopped = useSyncExternalStore(store.simulator.subscribeToInstances, () => store.isBrainStopped(brainId));
  if (isStopped) {
    return "stopped";
  }
  const hasFault = hasConsole && store.getBrainRuntimeFaults(brainId).length > 0;
  return hasFault || store.brainHasErrors(brainId) ? "warned" : undefined;
}

/**
 * The mark at the upper right corner of the positioned element around it: red for
 * a stopped brain, yellow for a warned one. It is for the eye alone: say it in the
 * name of what it stands on as well.
 */
export function ProblemMark({ trouble }: { trouble: BrainTrouble }) {
  return (
    <span
      aria-hidden="true"
      data-testid="brain-problem-mark"
      data-trouble={trouble}
      className={`pointer-events-none absolute -top-2.75 -right-2.5 inline-flex size-6 items-center justify-center rounded-full text-[0.9375rem] font-bold text-warning-foreground ring-3 ring-band-frame ${trouble === "stopped" ? "bg-stopped" : "bg-warning"}`}
    >
      !
    </span>
  );
}
