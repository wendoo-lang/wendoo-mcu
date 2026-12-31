import { toast } from "@wendoo/ui";
import { Download, LoaderCircle, type LucideIcon, Usb } from "lucide-react";
import { useSyncExternalStore } from "react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import type { BrainDeploy } from "@/services/brain-deploy";
import type { BrainRecord } from "@/services/microbit-sim-environment-store";

/** What a control shows and does that takes a brain toward a real micro:bit. */
export interface DeployAction {
  readonly icon: LucideIcon;
  /** Classes for the icon, but for its size. */
  readonly iconClasses: string;
  /** The word on the control. */
  readonly text: string;
  /** Its accessible name, which says which brain. */
  readonly label: string;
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

/** How `brain` gets onto a real micro:bit by the route of this browser: flashed to it or to its drive, or downloaded. */
export function useDeployAction(deploy: BrainDeploy, { id, name }: BrainRecord): DeployAction {
  const { simulator } = useMicrobitSimEnvironment();
  const flashingId = useSyncExternalStore(deploy.subscribe, deploy.getFlashingBrainId);
  const reason = useSyncExternalStore(
    simulator.subscribeToInstances,
    () => simulator.flashDiagnosticsForBrain(id)[0]?.message
  );
  const isStopped = reason !== undefined;
  const refuse = () => {
    toast.error(`A problem stops ${name}, so a micro:bit cannot run it.`, { description: reason });
  };
  if (deploy.route === "download") {
    return {
      icon: Download,
      iconClasses: "",
      text: "Download",
      label: `Download ${name} for a micro:bit`,
      isUnavailable: isStopped,
      run: isStopped ? refuse : () => deploy.downloadHex(id),
    };
  }
  const isFlashing = flashingId === id;
  return {
    icon: isFlashing ? LoaderCircle : Usb,
    iconClasses: isFlashing ? "animate-spin" : "rotate-45",
    text: isFlashing ? "Flashing..." : "Flash",
    label: isFlashing ? `Flashing ${name}...` : `Flash ${name} to a micro:bit`,
    isUnavailable: isStopped || flashingId !== undefined,
    run: isStopped ? refuse : () => void deploy.flash(id),
  };
}
