import { logger } from "@wendoo/core/app";
import { downloadTextFile, toast } from "@wendoo/ui";
import { buildWodalProgramImage, checkDeviceStartupFit } from "@wendoo/wodal";
import { fileStemOf } from "./file-names";
import { microbitFirmwareHex, microbitFirmwareMetadata } from "./firmware-asset";
import { patchFirmwareForImage, programJsonFromImage } from "./firmware-deploy";
import { isRemovableDriveMissingError } from "./folder-host-mode";
import { type MicrobitFlasher, usbErrorAdvice } from "./microbit-flasher";
import type { MicrobitSimEnvironmentStore } from "./microbit-sim-environment-store";

/** What {@link BrainDeploy} reads of the open project, and its way to the MICROBIT drive. */
type DeploySource = Pick<
  MicrobitSimEnvironmentStore,
  "getBrains" | "getBuildInputForBrain" | "exportBrainSource" | "flashesViaMicrobitDrive" | "writeHexToMicrobitDrive"
>;

/** How a brain gets onto a real micro:bit here: over WebUSB, as a file on the MICROBIT drive, or as a download. */
export type DeployRoute = "usb" | "drive" | "download";

/** Where the one flash there can be stands, and the brain it is of. */
export type FlashState = { readonly brainId: string } & (
  | {
      /** The person is choosing a micro:bit, or it is being connected. */
      readonly step: "choosing";
    }
  | {
      /** The brain is on its way. */
      readonly step: "working";
      /** How much of it is there, a whole number up to 100. Undefined where nothing tells. */
      readonly percentage: number | undefined;
    }
  | {
      /** The brain is on the micro:bit, since a moment ago. */
      readonly step: "done";
    }
);

/** What tells a person that a flash goes on and succeeds: the button that began it, from {@link FlashState}, or a toast. */
export type FlashTeller = "button" | "toast";

/** How long a flash stays "done", in milliseconds. */
const kDoneFor = 2500;

/** The action button a "too big for the micro:bit" toast offers. */
interface FitOverride {
  /** Action button label. */
  label: string;
  /** Reruns the deploy without the device fit check. */
  proceed: () => void;
}

/**
 * Takes the brains of the open project out of the app: onto a real micro:bit,
 * and into files. Each brain goes with every edit made so far. What goes wrong is
 * told in a toast; no method rejects.
 */
export class BrainDeploy {
  /** The way brains take to a real micro:bit, which stays the same while the page is open. */
  readonly route: DeployRoute;
  private flashState: FlashState | undefined;
  private doneTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly source: DeploySource,
    private readonly flasher: Pick<MicrobitFlasher, "isPaired" | "pair" | "flashHex">,
    isWebUsbSupported: boolean
  ) {
    this.route = source.flashesViaMicrobitDrive ? "drive" : isWebUsbSupported ? "usb" : "download";
  }

  /** Where the flash stands, for `useSyncExternalStore`. Undefined while there is none. */
  getFlashState = (): FlashState | undefined => this.flashState;

  /** Subscribes to {@link getFlashState}. Returns an unsubscribe function. */
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /**
   * Flashes a brain to a micro:bit over WebUSB, or to the MICROBIT drive where
   * that is the {@link route}. Without a connected micro:bit the person is asked
   * to choose one first, which a browser allows only right after a press; choosing
   * none ends it. Does nothing while a brain is being flashed. A brain that cannot
   * start on the device is refused, unless `skipFitCheck`.
   */
  async flash(brainId: string, teller: FlashTeller, skipFitCheck = false): Promise<void> {
    if (this.flashState && this.flashState.step !== "done") {
      return;
    }
    clearTimeout(this.doneTimer);
    let toastId: string | number | undefined;
    const work = (percentage?: number) => {
      this.setFlashState({ step: "working", brainId, percentage });
      if (teller === "toast") {
        const progress = percentage === undefined ? "" : ` ${percentage}%`;
        toastId = toast.loading(`Flashing micro:bit...${progress}`, { id: toastId });
      }
    };
    let isDone = false;
    try {
      if (this.route === "usb" && !this.flasher.isPaired()) {
        this.setFlashState({ step: "choosing", brainId });
        if (!(await this.flasher.pair())) {
          return;
        }
      }
      const hex = this.buildHex(
        brainId,
        skipFitCheck ? undefined : { label: "Flash anyway", proceed: () => void this.flash(brainId, teller, true) }
      );
      if (hex === undefined) {
        return;
      }
      work();
      if (this.route === "drive") {
        await this.source.writeHexToMicrobitDrive(`${this.fileStem(brainId)}.hex`, hex);
      } else {
        let last: number | undefined;
        await this.flasher.flashHex(hex, (percentage) => {
          const whole = Math.round(percentage);
          if (whole !== last) {
            last = whole;
            work(whole);
          }
        });
      }
      isDone = true;
      if (teller === "toast") {
        toast.success("Flashed micro:bit", { id: toastId });
      }
    } catch (error) {
      logger.warn("Flash failed:", error);
      toast.error(flashFailure(error), { id: toastId });
    } finally {
      this.setFlashState(isDone ? { step: "done", brainId } : undefined);
      if (isDone) {
        this.doneTimer = setTimeout(() => this.setFlashState(undefined), kDoneFor);
      }
    }
  }

  /**
   * Downloads the firmware with the brain in it as a `.hex` file, which a micro:bit
   * takes on its drive. With `tellsNextStep` a toast says so.
   */
  downloadHex(brainId: string, tellsNextStep = false, skipFitCheck = false): void {
    const hex = this.buildHex(
      brainId,
      skipFitCheck
        ? undefined
        : { label: "Download anyway", proceed: () => this.downloadHex(brainId, tellsNextStep, true) }
    );
    if (hex === undefined) {
      return;
    }
    downloadTextFile(hex, `${this.fileStem(brainId)}.hex`, "application/octet-stream");
    if (tellsNextStep) {
      toast("Copy the file to the MICROBIT drive.");
    }
  }

  /** Downloads the brain's built program as a JSON `.mcprogram`. */
  downloadProgram(brainId: string): void {
    const image = this.buildImage(brainId);
    if (image) {
      downloadTextFile(programJsonFromImage(image), `${this.fileStem(brainId)}.mcprogram`);
    }
  }

  /** Downloads the brain's editable source as a JSON `.brain` file. */
  async downloadSource(brainId: string): Promise<void> {
    const text = await this.source.exportBrainSource(brainId);
    if (text === undefined) {
      toast.error("Could not load brain");
      return;
    }
    downloadTextFile(text, `${this.fileStem(brainId)}.brain`);
  }

  /** Loads and builds a brain's program image, toasting on failure. */
  private buildImage(brainId: string) {
    const input = this.source.getBuildInputForBrain(brainId);
    if (!input) {
      toast.error("Could not load brain");
      return undefined;
    }
    const built = buildWodalProgramImage(input);
    if (!built.ok) {
      toast.error(built.errors[0]?.message ?? "Build failed");
      return undefined;
    }
    return built.image;
  }

  /**
   * Builds and patches a brain into firmware hex, toasting on failure. With
   * `fitOverride`, a brain that cannot start on the device is refused with a
   * toast whose action runs `fitOverride.proceed`; without it, that check is
   * skipped.
   */
  private buildHex(brainId: string, fitOverride?: FitOverride): string | undefined {
    const image = this.buildImage(brainId);
    if (!image) {
      return undefined;
    }
    if (fitOverride && !checkDeviceStartupFit(image, microbitFirmwareMetadata).ok) {
      toast.error("This brain is too big for the micro:bit.", {
        action: { label: fitOverride.label, onClick: fitOverride.proceed },
      });
      return undefined;
    }
    const result = patchFirmwareForImage(image, microbitFirmwareHex, microbitFirmwareMetadata);
    if (!result.ok) {
      logger.warn("Brain does not fit the firmware:", result.error);
      toast.error("This brain does not fit on the micro:bit.");
      return undefined;
    }
    return result.hex;
  }

  /** The name of a brain's files, without their extension. Read it after the brain, whose waiting edits can rename it. */
  private fileStem(brainId: string): string {
    return fileStemOf(this.source.getBrains().find(({ id }) => id === brainId)?.name ?? "", "brain");
  }

  private setFlashState(state: FlashState | undefined): void {
    this.flashState = state;
    for (const listener of this.listeners) {
      listener();
    }
  }
}

/** What to tell of a flash that failed with `error`. */
function flashFailure(error: unknown): string {
  if (isRemovableDriveMissingError(error)) {
    return "No micro:bit drive found. Plug the micro:bit in over USB, wait for the MICROBIT drive to appear, and try again.";
  }
  return usbErrorAdvice(error) ?? `Flash failed: ${error instanceof Error ? error.message : String(error)}`;
}
