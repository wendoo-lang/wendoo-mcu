/** Flashing over a connection that is stood in for, which reports as the connection library does. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ConnectionStatus, type FlashOptions, type MicrobitWebUSBConnection } from "@microbit/microbit-connection";
import { MicrobitFlasher } from "./microbit-flasher";

/** A flasher with a connected micro:bit, whose transfer goes as `transfer` says. */
async function pairedFlasher(transfer: (progress: FlashOptions["progress"]) => Promise<void>) {
  const flasher = new MicrobitFlasher(
    () =>
      ({
        initialize: async () => {},
        connect: async () => ConnectionStatus.CONNECTED,
        flash: (_data: unknown, { progress }: FlashOptions) => transfer(progress),
      }) as unknown as MicrobitWebUSBConnection
  );
  assert.ok(await flasher.pair());
  return flasher;
}

describe("the progress of a flash", () => {
  it("is told as a percentage, from the fraction the library reports", async () => {
    const flasher = await pairedFlasher(async (progress) => {
      progress(0, true);
      progress(0.5, true);
      progress(1, true);
      progress(undefined, true);
    });
    const told: number[] = [];
    await flasher.flashHex(":00", (percentage) => told.push(percentage));
    assert.deepEqual(told, [0, 50, 100]);
  });

  it("does not run to its end as the transfer fails", async () => {
    const flasher = await pairedFlasher(async (progress) => {
      progress(0.25, true);
      progress(undefined, true);
      throw new Error("unplugged");
    });
    const told: number[] = [];
    await assert.rejects(flasher.flashHex(":00", (percentage) => told.push(percentage)));
    assert.deepEqual(told, [25]);
  });
});
