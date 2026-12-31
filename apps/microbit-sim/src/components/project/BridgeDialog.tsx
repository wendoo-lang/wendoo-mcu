import { useDocsSidebar } from "@wendoo/docs";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Switch } from "@wendoo/ui";
import { BookOpen } from "lucide-react";
import { useSyncExternalStore } from "react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import { BridgeConnectionStatus, BridgeViewMark, bridgeConnectionView } from "../BridgeConnectionStatus";
import { CompileDiagnosticsConsole } from "../CompileDiagnosticsConsole";

/** The open project's bridge as the store has it: whether it is switched on, and its connection. */
function useBridge() {
  const store = useMicrobitSimEnvironment();
  const { bridgeEnabled } = useSyncExternalStore(store.subscribeToUiPreferences, store.getUiPreferences);
  const status = useSyncExternalStore(store.subscribeToBridgeStatus, store.getBridgeStatusSnapshot);
  const paired = useSyncExternalStore(store.subscribeToBridgePaired, store.getBridgePairedSnapshot);
  const errorCode = useSyncExternalStore(store.subscribeToBridgeErrorCode, store.getBridgeErrorCodeSnapshot);
  const joinCode = useSyncExternalStore(store.subscribeToBridgeJoinCode, store.getBridgeJoinCodeSnapshot);
  return { bridgeEnabled, status, paired, errorCode, joinCode };
}

/** The state of the VS Code bridge in a word, while it is switched on. */
export function BridgeStateMark() {
  const { bridgeEnabled, status, paired, errorCode } = useBridge();
  return bridgeEnabled && <BridgeViewMark view={bridgeConnectionView(status, paired, errorCode)} />;
}

/**
 * The VS Code bridge of the open project: its switch and its connection, the way
 * to the page about it, and what the latest compile of the project found wrong.
 * Its top edge stays where it is as its content grows.
 */
export function BridgeDialog({ onClose }: { onClose: () => void }) {
  const store = useMicrobitSimEnvironment();
  const { bridgeEnabled, ...connection } = useBridge();
  const compileDiagnostics = useSyncExternalStore(
    store.subscribeToCompileDiagnostics,
    store.getCompileDiagnosticsSnapshot
  );
  const { open: openDocs, navigateToEntry } = useDocsSidebar();
  return (
    <Dialog
      open
      onOpenChange={(isOpen) => {
        if (!isOpen) {
          onClose();
        }
      }}
    >
      <DialogContent
        data-testid="bridge-dialog"
        className="top-[22vh] block max-h-[calc(78vh-1rem)] max-w-120 translate-y-0 overflow-y-auto rounded-[1.25rem] sm:rounded-[1.25rem] data-[state=open]:slide-in-from-top-2"
      >
        <DialogHeader>
          <DialogTitle className="text-xl">VS Code Bridge</DialogTitle>
          <DialogDescription className="text-[0.9375rem]">
            Write your own tiles in TypeScript, in VS Code.
          </DialogDescription>
        </DialogHeader>
        <div className="mt-4">
          <BridgeConnectionStatus
            {...connection}
            onReconnect={() => store.connectBridge()}
            control={
              <Switch
                data-testid="bridge-switch"
                checked={bridgeEnabled}
                onCheckedChange={(isOn) => store.setBridgeEnabled(isOn)}
                aria-label="VS Code Bridge"
              />
            }
          />
        </div>
        <button
          type="button"
          data-testid="bridge-help"
          className="mt-2.5 -ml-2 inline-flex min-h-11 cursor-pointer items-center gap-2.25 rounded-lg px-2 text-[0.9375rem] font-medium text-ring hover:bg-accent"
          onClick={() => {
            onClose();
            openDocs();
            navigateToEntry("concepts", "vscode");
          }}
        >
          <BookOpen aria-hidden="true" className="size-4.5" />
          How to connect VS Code
        </button>
        {compileDiagnostics.length > 0 && (
          <section className="mt-2.5 border-t border-border pt-4">
            <h3 className="mb-2 font-medium">Build issues</h3>
            <CompileDiagnosticsConsole diagnostics={compileDiagnostics} />
          </section>
        )}
      </DialogContent>
    </Dialog>
  );
}
