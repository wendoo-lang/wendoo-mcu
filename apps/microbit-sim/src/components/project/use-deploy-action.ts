import { toast } from "@wendoo/ui";
import { Check, Download, LoaderCircle, type LucideIcon, Usb } from "lucide-react";
import { useSyncExternalStore } from "react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import type { BrainDeploy, FlashTeller } from "@/services/brain-deploy";
import type { BrainRecord } from "@/services/microbit-sim-environment-store";

/** What a control shows and does that takes a brain toward a real micro:bit. */
export interface DeployAction {
  readonly icon: LucideIcon;
  /** Classes for the icon, but for its size. */
  readonly iconClasses: string;
  /** The word on the control. */
  readonly text: string;
  /** How much of the brain is on the micro:bit while it is flashed, from 0 to 100, where that is known. */
  readonly percentage: number | undefined;
  /** Its accessible name, which says which brain, and what is done with it now. */
  readonly label: string;
  /** What a screen reader is to be told as it changes: that the brain is being flashed, and that it was. Else empty. */
  readonly news: string;
  /**
   * What the control is in: `ready` for a press, `waiting` for a micro:bit or for a
   * flash whose percentage is not known, `working`, `done` for a moment, or `blocked`
   * by a problem of the brain or by another brain that is flashed.
   */
  readonly phase: "ready" | "waiting" | "working" | "done" | "blocked";
  /**
   * Whether the brain cannot be taken there now, because a brain is being flashed,
   * this one or another, or because the brain is stopped. Mark the control as
   * `aria-disabled` and keep it pressable: {@link run} then says why a stopped brain
   * cannot be taken, and does nothing else.
   */
  readonly isUnavailable: boolean;
  /** Call it right in the handler of a press: the browser asks for a micro:bit only then. */
  run(): void;
}

/**
 * How `brain` gets onto a real micro:bit by the route of this browser: flashed to
 * it or to its drive, or downloaded. `teller` tells of a flash begun by the control.
 */
export function useDeployAction(deploy: BrainDeploy, { id, name }: BrainRecord, teller: FlashTeller): DeployAction {
  const store = useMicrobitSimEnvironment();
  const { simulator } = store;
  const flash = useSyncExternalStore(deploy.subscribe, deploy.getFlashState);
  const reason = useSyncExternalStore(
    simulator.subscribeToInstances,
    () => simulator.flashDiagnosticsForBrain(id)[0]?.message
  );
  const isStopped = reason !== undefined;
  const refuse = () => {
    const isMarked = store.getBrainDiagnostics(id).some(({ severity, pageId }) => severity === "error" && pageId);
    toast.error(`A problem stops ${name}, so a micro:bit cannot run it.`, {
      description: isMarked ? "The red mark in its rules says what is wrong." : reason,
    });
  };
  if (deploy.route === "download") {
    return {
      icon: Download,
      iconClasses: "",
      text: "Download",
      percentage: undefined,
      label: `Download ${name} for a micro:bit`,
      news: "",
      phase: isStopped ? "blocked" : "ready",
      isUnavailable: isStopped,
      run: isStopped ? refuse : () => deploy.downloadHex(id, true),
    };
  }
  const isUnavailable = isStopped || (flash !== undefined && flash.step !== "done");
  const run = isStopped ? refuse : () => void deploy.flash(id, teller);
  const own = flash?.brainId === id ? flash : undefined;
  if (own?.step === "done") {
    const label = `Flashed ${name} to a micro:bit`;
    return {
      icon: Check,
      iconClasses: "",
      text: "Flashed",
      percentage: undefined,
      label,
      news: label,
      phase: "done",
      isUnavailable,
      run,
    };
  }
  if (own) {
    const isWorking = own.step === "working";
    const percentage = isWorking ? own.percentage : undefined;
    const label = isWorking ? `Flashing ${name} to a micro:bit` : `Choosing a micro:bit for ${name}`;
    return {
      icon: LoaderCircle,
      iconClasses: "animate-spin",
      text: "Flash",
      percentage,
      label,
      news: isWorking ? label : "",
      phase: percentage === undefined ? "waiting" : "working",
      isUnavailable,
      run,
    };
  }
  return {
    icon: Usb,
    iconClasses: "rotate-45",
    text: "Flash",
    percentage: undefined,
    label: `Flash ${name} to a micro:bit`,
    news: "",
    phase: isUnavailable ? "blocked" : "ready",
    isUnavailable,
    run,
  };
}
