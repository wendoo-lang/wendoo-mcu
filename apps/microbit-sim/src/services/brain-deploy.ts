import { downloadTextFile, toast } from "@wendoo/ui";
import { buildWodalProgramImage, checkDeviceStartupFit } from "@wendoo/wodal";
import { fileStemOf } from "./file-names";
import { microbitFirmwareHex, microbitFirmwareMetadata } from "./firmware-asset";
import { patchFirmwareForImage, programJsonFromImage } from "./firmware-deploy";
import { isRemovableDriveMissingError } from "./folder-host-mode";
import type { MicrobitFlasher } from "./microbit-flasher";
import type { MicrobitSimEnvironmentStore } from "./microbit-sim-environment-store";

/** What {@link BrainDeploy} reads of the open project, and its way to the MICROBIT drive. */
type DeploySource = Pick<
  MicrobitSimEnvironmentStore,
  "getBrains" | "getBuildInputForBrain" | "exportBrainSource" | "flashesViaMicrobitDrive" | "writeHexToMicrobitDrive"
>;

/** How a brain gets onto a real micro:bit here: over WebUSB, as a file on the MICROBIT drive, or as a download. */
export type DeployRoute = "usb" | "drive" | "download";

/** The action button a "too big for the micro:bit" toast offers. */
interface FitOverride {
  /** Action button label. */
  label: string;
  /** Reruns the deploy without the device fit check. */
  proceed: () => void;
}

/**
 * Takes the brains of the open project out of the app: onto a real micro:bit,
 * and into files. Each brain goes with every edit made so far. What happens, and
 * what goes wrong, is told in toasts; no method rejects.
 */
export class BrainDeploy {
  /** The way brains take to a real micro:bit, which stays the same while the page is open. */
  readonly route: DeployRoute;
  private flashingBrainId: string | undefined;
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly source: DeploySource,
    private readonly flasher: Pick<MicrobitFlasher, "isPaired" | "pair" | "flashHex">,
    isWebUsbSupported: boolean
  ) {
    this.route = source.flashesViaMicrobitDrive ? "drive" : isWebUsbSupported ? "usb" : "download";
  }

  /** The brain being flashed, from the choosing of a micro:bit on, for `useSyncExternalStore`. One is flashed at a time. */
  getFlashingBrainId = (): string | undefined => this.flashingBrainId;

  /** Subscribes to {@link getFlashingBrainId}. Returns an unsubscribe function. */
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
  async flash(brainId: string, skipFitCheck = false): Promise<void> {
    if (this.flashingBrainId !== undefined) {
      return;
    }
    this.setFlashingBrainId(brainId);
    const fitOverride = skipFitCheck
      ? undefined
      : { label: "Flash anyway", proceed: () => void this.flash(brainId, true) };
    try {
      await (this.route === "drive"
        ? this.flashToDrive(brainId, fitOverride)
        : this.flashOverUsb(brainId, fitOverride));
    } finally {
      this.setFlashingBrainId(undefined);
    }
  }

  /** Downloads the firmware with the brain in it as a `.hex` file, which a micro:bit takes on its drive. */
  downloadHex(brainId: string, skipFitCheck = false): void {
    const hex = this.buildHex(
      brainId,
      skipFitCheck ? undefined : { label: "Download anyway", proceed: () => this.downloadHex(brainId, true) }
    );
    if (hex !== undefined) {
      downloadTextFile(hex, `${this.fileStem(brainId)}.hex`, "application/octet-stream");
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

  private async flashOverUsb(brainId: string, fitOverride: FitOverride | undefined): Promise<void> {
    let toastId: string | number | undefined;
    try {
      if (!this.flasher.isPaired() && !(await this.flasher.pair())) {
        return;
      }
      const hex = this.buildHex(brainId, fitOverride);
      if (hex === undefined) {
        return;
      }
      toastId = toast.loading("Flashing micro:bit...");
      await this.flasher.flashHex(hex, (percentage) =>
        toast.loading(`Flashing micro:bit... ${Math.round(percentage)}%`, { id: toastId })
      );
      toast.success("Flashed micro:bit", { id: toastId });
    } catch (error) {
      toast.error(`Flash failed: ${error instanceof Error ? error.message : String(error)}`, { id: toastId });
    }
  }

  private async flashToDrive(brainId: string, fitOverride: FitOverride | undefined): Promise<void> {
    const toastId = toast.loading("Flashing micro:bit...");
    try {
      const hex = this.buildHex(brainId, fitOverride);
      if (hex === undefined) {
        toast.dismiss(toastId);
        return;
      }
      await this.source.writeHexToMicrobitDrive(`${this.fileStem(brainId)}.hex`, hex);
      toast.success("Flashed micro:bit", { id: toastId });
    } catch (error) {
      if (isRemovableDriveMissingError(error)) {
        toast.error(
          "No micro:bit drive found. Plug the micro:bit in over USB, wait for the MICROBIT drive to appear, and try again.",
          { id: toastId }
        );
      } else {
        toast.error(`Flash failed: ${error instanceof Error ? error.message : String(error)}`, { id: toastId });
      }
    }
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
      toast.error(
        `Program too large: needs ${result.error.requiredBytes} bytes, region holds ${result.error.regionSize}`
      );
      return undefined;
    }
    return result.hex;
  }

  /** The name of a brain's files, without their extension. Read it after the brain, whose waiting edits can rename it. */
  private fileStem(brainId: string): string {
    return fileStemOf(this.source.getBrains().find(({ id }) => id === brainId)?.name ?? "", "brain");
  }

  private setFlashingBrainId(brainId: string | undefined): void {
    this.flashingBrainId = brainId;
    for (const listener of this.listeners) {
      listener();
    }
  }
}
