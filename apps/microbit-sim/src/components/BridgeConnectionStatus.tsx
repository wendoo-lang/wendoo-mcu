import { type AppBridgeState, BridgeSessionErrorCode } from "@wendoo/bridge-app";
import { Check, Copy } from "lucide-react";
import { type ReactNode, useState } from "react";

/**
 * What the app shows about the VS Code bridge's connection:
 *
 * - `off` -- the bridge is not connected and no failure is held;
 * - `connecting` -- the bridge is opening or reopening its connection;
 * - `waiting` -- connected, with VS Code not in the session yet or away;
 * - `connected` -- the session is connected with VS Code;
 * - `held` -- a failure ended the connection, which stays down until the
 *   person acts on the notice.
 */
export type BridgeConnectionView = "off" | "connecting" | "waiting" | "connected" | "held";

/** The {@link BridgeConnectionView} for a reading of the bridge's status, pairing, and error code. */
export function bridgeConnectionView(
  status: AppBridgeState,
  paired: boolean,
  errorCode: BridgeSessionErrorCode | undefined
): BridgeConnectionView {
  if (errorCode !== undefined) return "held";
  if (status === "connecting" || status === "reconnecting") return "connecting";
  if (status === "disconnected") return "off";
  return paired ? "connected" : "waiting";
}

const STATUS_LABELS: Record<BridgeConnectionView, string> = {
  off: "disconnected",
  connecting: "connecting",
  waiting: "waiting for VS Code",
  connected: "connected",
  held: "disconnected",
};

const DOT_CLASSES: Record<BridgeConnectionView, string> = {
  off: "border-muted-foreground",
  connecting: "border-warning bg-warning",
  waiting: "border-warning bg-warning",
  connected: "border-success bg-success",
  held: "border-warning",
};

/** The mark of a view: a round dot, filled while there is a connection or one is being made. */
function StatusDot({ view }: { view: BridgeConnectionView }) {
  return <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full border-2 ${DOT_CLASSES[view]}`} />;
}

/** A view in a short word with its mark, for a line that has other content too. */
export function BridgeViewMark({ view }: { view: BridgeConnectionView }) {
  return (
    <span data-testid="bridge-mark" data-state={view} className="inline-flex items-center gap-1.5">
      <StatusDot view={view} />
      <span className="text-sm font-normal text-muted-foreground">
        {view === "waiting" ? "waiting" : STATUS_LABELS[view]}
      </span>
    </span>
  );
}

/** What the hold notice says for `code`. */
function holdMessage(code: BridgeSessionErrorCode): string {
  switch (code) {
    case BridgeSessionErrorCode.SESSION_REPLACED:
      return "Another tab took over this project's VS Code connection.";
    case BridgeSessionErrorCode.SESSION_ENDED:
      return "VS Code ended the session.";
    case BridgeSessionErrorCode.OUTBOUND_QUEUE_OVERFLOW:
      return "Changes piled up while VS Code was offline, so they were discarded.";
    case BridgeSessionErrorCode.PROTOCOL_VERSION_MISMATCH:
      return "This app and the VS Code bridge speak different versions. Reload to update the app.";
    default:
      return "The VS Code connection stopped.";
  }
}

/** Props of {@link BridgeConnectionStatus}. */
export interface BridgeConnectionStatusProps {
  status: AppBridgeState;
  /** Whether the session is connected with VS Code. */
  paired: boolean;
  /** Stable code of the failure that ended the latest connection, if one did. */
  errorCode: BridgeSessionErrorCode | undefined;
  /** The join code to enter in VS Code, while the session has one. */
  joinCode: string | undefined;
  /** What switches the bridge on and off. It stands beside the status. */
  control?: ReactNode;
  /** Connects the bridge again. */
  onReconnect: () => void;
}

const kActionClasses =
  "inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg border border-ring/70 px-3.75 text-[0.9375rem] font-medium transition-colors hover:bg-accent";

/**
 * The VS Code bridge connection readout: the status beside its switch; the join
 * code to enter in VS Code with a copy affordance while there is one, and what
 * to do with it while the bridge waits; and, when a failure holds the connection
 * down, a notice carrying its stable code with the way back -- reconnecting, or
 * reloading the app after a version rejection.
 */
export function BridgeConnectionStatus({
  status,
  paired,
  errorCode,
  joinCode,
  control,
  onReconnect,
}: BridgeConnectionStatusProps) {
  const [copied, setCopied] = useState(false);
  const view = bridgeConnectionView(status, paired, errorCode);
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      return; // The browser allows no copying here. The code can be selected.
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div className="divide-y divide-border rounded-[0.875rem] border border-border">
      <div className="flex min-h-15 items-center gap-3 px-4 py-2">
        <StatusDot view={view} />
        <output data-testid="bridge-status" data-state={view} className="min-w-0 flex-1 font-medium">
          {view === "connecting" ? status : STATUS_LABELS[view]}
        </output>
        {control}
      </div>
      {joinCode && (status === "connected" || status === "reconnecting") && (
        <div className="py-3.25 pr-3.5 pl-4">
          <p className="mb-1.5 text-sm text-muted-foreground">Join code</p>
          <div className="flex items-center gap-2.5">
            <code
              data-testid="bridge-join-code"
              className="min-w-0 flex-1 font-mono text-[1.1875rem] font-semibold wrap-anywhere select-all"
            >
              {joinCode}
            </code>
            <button
              type="button"
              data-testid="bridge-copy"
              data-copied={copied}
              className={kActionClasses}
              onClick={() => void copy(joinCode)}
            >
              {copied ? (
                <Check className="size-4.5" aria-hidden="true" />
              ) : (
                <Copy className="size-4.5" aria-hidden="true" />
              )}
              <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
            </button>
          </div>
          {view === "waiting" && (
            <p data-testid="bridge-next-step" className="mt-2.75 text-[0.9375rem]">
              In VS Code, run <b className="font-semibold">Wendoo: Connect</b> and paste the code.
            </p>
          )}
        </div>
      )}
      {errorCode !== undefined && (
        <div
          data-testid="bridge-hold-notice"
          data-code={errorCode}
          className="flex items-center gap-3 py-3 pr-3.5 pl-4 text-[0.9375rem]"
        >
          <p className="flex-1 text-brain-amber-ink">{holdMessage(errorCode)}</p>
          {errorCode === BridgeSessionErrorCode.PROTOCOL_VERSION_MISMATCH ? (
            <button
              type="button"
              data-testid="bridge-reload"
              className={kActionClasses}
              onClick={() => {
                window.location.reload();
              }}
            >
              Reload
            </button>
          ) : (
            <button type="button" data-testid="bridge-reconnect" className={kActionClasses} onClick={onReconnect}>
              Reconnect
            </button>
          )}
        </div>
      )}
    </div>
  );
}
