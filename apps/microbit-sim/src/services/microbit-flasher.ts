/**
 * WebUSB flashing of a patched firmware hex to a micro:bit, via the micro:bit
 * connection library. The user pairs a device once (the browser permission
 * prompt); the connection is held for the session and reused by every flash,
 * with the library's reconnect handling keeping the paired state in sync.
 *
 * Flashing uses the library's partial flash: it checksums every flash page on
 * the device and writes only the pages that differ from the hex (normally just
 * the program region), falling back to a full flash when most pages differ, as
 * on a bare board or one running a different firmware build. WebUSB is Chromium-only; on
 * browsers without it ({@link isWebUsbSupported} is false) a download is the
 * fallback.
 */

import {
  ConnectionStatus,
  createWebUSBConnection,
  DeviceError,
  type MicrobitWebUSBConnection,
} from "@microbit/microbit-connection";

/** True when this browser exposes the WebUSB API the flash path needs. */
export function isWebUsbSupported(): boolean {
  return typeof navigator !== "undefined" && "usb" in navigator;
}

/**
 * What a person can do about `error`, a failure of {@link MicrobitFlasher}, in a
 * sentence or two. Undefined where the connection library's code for it tells nothing of use.
 */
export function usbErrorAdvice(error: unknown): string | undefined {
  switch (error instanceof DeviceError ? error.code : undefined) {
    case "device-disconnected":
    case "timeout-error":
      return "No micro:bit found. Check the USB cable.";
    case "reconnect-microbit":
      return "The micro:bit stopped answering. Unplug it, plug it in again, and try again.";
    case "clear-connect":
      return "Another tab or app is using the micro:bit. Close it, and try again.";
    case "update-req":
      return "This micro:bit needs a firmware update. Find out how at microbit.org.";
    default:
      return undefined;
  }
}

/** Holds the paired micro:bit for the session and flashes patched firmware hex to it. A single instance backs the UI. */
export class MicrobitFlasher {
  private connection: MicrobitWebUSBConnection | undefined;

  constructor(private readonly createConnection: () => MicrobitWebUSBConnection = createWebUSBConnection) {}

  /** Whether a device is currently connected and ready to flash. */
  isPaired = (): boolean => this.connection?.status === ConnectionStatus.CONNECTED;

  /**
   * Prompts the user to select a micro:bit and connects it. Call it right after a
   * press, or the browser shows no prompt. Resolves with false if the user selects
   * none, and rejects if the device fails to connect. The connection is held for
   * the session; the library tracks status and reconnects on disruption.
   */
  async pair(): Promise<boolean> {
    if (!this.connection) {
      const connection = this.createConnection();
      await connection.initialize();
      this.connection = connection;
    }
    try {
      const status = await this.connection.connect();
      if (status !== ConnectionStatus.CONNECTED) {
        throw new Error(`micro:bit not connected (${status})`);
      }
      return true;
    } catch (error) {
      if (error instanceof DeviceError && error.code === "no-device-selected") {
        return false;
      }
      throw error;
    }
  }

  /**
   * Flashes `firmwareHex` (patched Intel HEX) to the paired device with a partial
   * flash. `onProgress` receives a 0..100 percentage, which starts over where the
   * library falls back from one way of flashing to the other.
   * Throws if no device is paired or the transfer fails.
   */
  async flashHex(firmwareHex: string, onProgress?: (percentage: number) => void): Promise<void> {
    const connection = this.connection;
    if (!connection) {
      throw new Error("No micro:bit paired");
    }
    await connection.flash(async () => firmwareHex, {
      partial: true,
      // The library reports a fraction, and undefined once it is through or has failed.
      progress: (fraction: number | undefined) => {
        if (fraction !== undefined) {
          onProgress?.(fraction * 100);
        }
      },
    });
  }
}

/** The session-wide flasher that every flash goes through. */
export const microbitFlasher = new MicrobitFlasher();
