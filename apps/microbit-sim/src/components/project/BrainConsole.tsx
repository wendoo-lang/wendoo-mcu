import type { BadgeAction, PanelUnderRules } from "@wendoo/ui";
import { SquareTerminal } from "lucide-react";
import { type Ref, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import { ConsoleOutputList, type ConsoleOutputRow } from "../ConsoleOutputList";

/** What the latest compile of the open project found, word for word, and after it the runtime faults of the brain `brainId`, as errors under its name. */
function useConsoleRows(brainId: string): readonly ConsoleOutputRow[] {
  const store = useMicrobitSimEnvironment();
  const diagnostics = useSyncExternalStore(store.subscribeToCompileDiagnostics, store.getCompileDiagnosticsSnapshot);
  const faults = useSyncExternalStore(store.subscribeToRuntimeFaults, () => store.getBrainRuntimeFaults(brainId));
  const brains = useSyncExternalStore(store.subscribeToBrains, store.getBrains);
  const brainName = brains.find(({ id }) => id === brainId)?.name ?? "";
  return [
    ...diagnostics.map(({ path, range, severity, message }) => ({
      severity,
      location: `${path}:${range.startLine}:${range.startColumn}`,
      message,
    })),
    ...faults.map(({ message }) => ({ severity: "error" as const, location: brainName, message })),
  ];
}

/** What the bar of the console shows: its name, and how many errors it lists. */
function ConsoleTitle({ brainId }: { brainId: string }) {
  const count = useConsoleRows(brainId).filter(({ severity }) => severity === "error").length;
  return (
    <span className="flex items-center gap-2.25 font-mono text-[0.8125rem] font-medium">
      <SquareTerminal aria-hidden="true" className="size-4.25" />
      Console{" "}
      {count > 0 && (
        <span
          data-testid="console-error-count"
          data-count={count}
          className="rounded-md bg-stopped px-2.25 py-0.5 font-bold text-warning-foreground"
        >
          {count} {count === 1 ? "error" : "errors"}
        </span>
      )}
    </span>
  );
}

function ConsoleContent({ brainId, listRef }: { brainId: string; listRef: Ref<HTMLUListElement> }) {
  const rows = useConsoleRows(brainId);
  return rows.length > 0 ? (
    <ConsoleOutputList ref={listRef} rows={rows} label="Console" />
  ) : (
    <p className="px-4 py-2 font-mono text-[0.8125rem] text-muted-foreground">No errors.</p>
  );
}

/** The console of the open project beside one of its brains, as the brain editor takes it. */
export interface BrainConsole {
  readonly panel: PanelUnderRules;
  /** Opens the console and gives it the keyboard. */
  readonly brokenTileAction: BadgeAction;
}

/**
 * The console beside the brain `brainId`: the errors in the project's TypeScript
 * and the brain's runtime faults. It is shut until the person opens it. Undefined
 * in a project that has no TypeScript of its own and no installed library with any.
 */
export function useBrainConsole(brainId: string): BrainConsole | undefined {
  const store = useMicrobitSimEnvironment();
  const hasTypeScript = useSyncExternalStore(store.subscribeToHasTypeScript, store.getHasTypeScript);
  const [isOpen, setIsOpen] = useState(false);
  const listRef = useRef<HTMLUListElement>(null);
  const brokenTileAction = useMemo(
    () => ({
      label: "Show it in the console.",
      run: () => {
        flushSync(() => setIsOpen(true));
        listRef.current?.focus({ preventScroll: true });
      },
    }),
    []
  );
  if (!hasTypeScript) {
    return undefined;
  }
  return {
    panel: {
      title: <ConsoleTitle brainId={brainId} />,
      content: <ConsoleContent brainId={brainId} listRef={listRef} />,
      isOpen,
      setOpen: setIsOpen,
    },
    brokenTileAction,
  };
}
