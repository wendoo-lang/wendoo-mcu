/**
 * The ways a brain leaves the app, with a stand-in for the micro:bit, for the
 * MICROBIT drive and for the browser's download. The builds and the patched
 * firmware are real.
 */

import "./test-only-vite-modules";
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { FolderSessionError, FolderSessionErrorCode } from "@wendoo/bridge-app";
import { BrainDef, mkSensorTileId } from "@wendoo/core/app";
import type { BrainPageDef } from "@wendoo/core/brain/model";
import { toast } from "@wendoo/ui";
import { getWodalDeviceProfile, WodalDeviceProfileId } from "@wendoo/wodal";
import { createMicroBitV2Environment, MicroBitV2HostActions } from "@wendoo/wodal/targets/microbit-v2";

const { BrainDeploy } = await import("./brain-deploy");

const environment = createMicroBitV2Environment();
const deviceProfile = getWodalDeviceProfile(WodalDeviceProfileId.MICROBIT_V2);

/** More root rules than the device has fibers for, so that a brain with as many cannot start on it. */
const kTooManyRules = deviceProfile.maxFibers + 1;

function brainOf(name: string, ruleCount: number): BrainDef {
  const brainDef = BrainDef.emptyBrainDef(environment.brainServices, name);
  const page = brainDef.pages().get(0) as BrainPageDef;
  const sensor = environment.brainServices.edit.tiles.get(mkSensorTileId(MicroBitV2HostActions.ButtonA.key))!;
  for (let i = 0; i < ruleCount; i++) {
    const rule = i === 0 ? page.children().get(0)! : page.appendNewRule()!;
    rule.when().appendTile(sensor);
  }
  return brainDef;
}

const BRAINS: Readonly<Record<string, BrainDef>> = {
  small: brainOf("Door bell!", 1),
  big: brainOf("Big", kTooManyRules),
};

/** The names of the files downloaded. */
let downloads: string[];
let writeToDrive: ReturnType<typeof mock.fn<(filename: string, hex: string) => Promise<void>>>;
/** Whether a micro:bit is connected. */
let isPaired: boolean;
let pair: ReturnType<typeof mock.fn<() => Promise<boolean>>>;
let flashHex: ReturnType<typeof mock.fn<(hex: string) => Promise<void>>>;
/** How often each sort of toast was raised. */
let toasts: () => { success: number; error: number; dismissed: number };
/** Presses the button of the last toast that told of an error. Fails where it has none. */
let pressToastAction: () => void;

beforeEach(() => {
  downloads = [];
  writeToDrive = mock.fn(async () => {});
  isPaired = true;
  pair = mock.fn(async () => true);
  flashHex = mock.fn(async () => {});
  const success = mock.method(toast, "success", () => 1);
  const error = mock.method(toast, "error", () => 1);
  const dismiss = mock.method(toast, "dismiss", () => 1);
  mock.method(toast, "loading", () => 1);
  toasts = () => ({
    success: success.mock.callCount(),
    error: error.mock.callCount(),
    dismissed: dismiss.mock.callCount(),
  });
  pressToastAction = () => {
    const last = error.mock.calls[error.mock.callCount() - 1]!;
    const options = (last.arguments as unknown[])[1] as { action: { onClick: () => void } };
    options.action.onClick();
  };
  mock.method(URL, "createObjectURL", () => "blob:");
  mock.method(URL, "revokeObjectURL", () => {});
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {
      createElement: () => ({
        download: "",
        click() {
          downloads.push(this.download);
        },
      }),
      body: { appendChild: () => {}, removeChild: () => {} },
    },
  });
});

afterEach(() => {
  mock.restoreAll();
  Reflect.deleteProperty(globalThis, "document");
});

function deployBy({ drive = false, webUsb = false }: { drive?: boolean; webUsb?: boolean }) {
  return new BrainDeploy(
    {
      getBrains: () => Object.entries(BRAINS).map(([id, brainDef]) => ({ id, name: brainDef.name() })),
      getBuildInputForBrain: (id) => BRAINS[id] && { brainDef: BRAINS[id], environment, deviceProfile },
      exportBrainSource: async (id) => BRAINS[id] && "{}",
      flashesViaMicrobitDrive: drive,
      writeHexToMicrobitDrive: writeToDrive,
    },
    { isPaired: () => isPaired, pair, flashHex },
    webUsb
  );
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

describe("the route to a real micro:bit", () => {
  it("is the drive where the host has one, WebUSB where the browser has it, and else a download", () => {
    assert.equal(deployBy({ drive: true, webUsb: true }).route, "drive");
    assert.equal(deployBy({ webUsb: true }).route, "usb");
    assert.equal(deployBy({}).route, "download");
  });
});

describe("a flash", () => {
  it("writes the brain's firmware to the connected micro:bit", async () => {
    await deployBy({ webUsb: true }).flash("small");

    assert.equal(flashHex.mock.callCount(), 1);
    assert.match(flashHex.mock.calls[0]!.arguments[0], /^:/);
    assert.deepEqual(toasts(), { success: 1, error: 0, dismissed: 0 });
  });

  for (const drive of [false, true]) {
    it(`refuses a brain too big for the device, until the person asks for it, ${drive ? "to the drive" : "over USB"}`, async () => {
      const target = drive ? writeToDrive : flashHex;
      const deploy = deployBy({ drive, webUsb: true });
      await deploy.flash("big");
      assert.equal(target.mock.callCount(), 0);
      assert.equal(deploy.getFlashingBrainId(), undefined);
      assert.deepEqual(toasts(), { success: 0, error: 1, dismissed: drive ? 1 : 0 });

      pressToastAction();
      await settle();
      assert.equal(target.mock.callCount(), 1);
      assert.equal(toasts().success, 1);
    });
  }

  it("tells of a transfer that failed", async () => {
    flashHex.mock.mockImplementation(async () => {
      throw new Error("unplugged");
    });
    const deploy = deployBy({ webUsb: true });
    await deploy.flash("small");

    assert.deepEqual(toasts(), { success: 0, error: 1, dismissed: 0 });
    assert.equal(deploy.getFlashingBrainId(), undefined);
  });

  it("names a file on the drive after the brain", async () => {
    await deployBy({ drive: true }).flash("small");
    assert.equal(writeToDrive.mock.calls[0]!.arguments[0], "Door-bell.hex");
  });

  for (const during of ["the choosing of a micro:bit", "a transfer over USB", "a write to the drive"]) {
    it(`is the only one during ${during}, says for which brain, and leaves the way free after it`, async () => {
      let finish = () => {};
      const waiting = new Promise<void>((resolve) => {
        finish = resolve;
      });
      const drive = during === "a write to the drive";
      isPaired = during === "a transfer over USB";
      const target = drive ? writeToDrive : flashHex;
      const slow = drive || isPaired ? target : pair;
      if (slow === pair) {
        pair.mock.mockImplementationOnce(() => waiting.then(() => true));
      } else {
        target.mock.mockImplementationOnce(() => waiting);
      }
      const deploy = deployBy({ drive, webUsb: true });
      const told: (string | undefined)[] = [];
      deploy.subscribe(() => told.push(deploy.getFlashingBrainId()));

      const first = deploy.flash("small");
      await deploy.flash("small");
      await deploy.flash("big");
      assert.equal(slow.mock.callCount(), 1);
      assert.deepEqual(told, ["small"]);
      finish();
      await first;
      assert.equal(target.mock.callCount(), 1);
      assert.deepEqual(toasts(), { success: 1, error: 0, dismissed: 0 });

      await deploy.flash("small");
      assert.equal(target.mock.callCount(), 2);
      assert.deepEqual(told, ["small", undefined, "small", undefined]);
    });
  }

  it("asks for a micro:bit first where none is connected, at once in the press, and then writes to it", async () => {
    isPaired = false;
    const flashing = deployBy({ webUsb: true }).flash("small");
    assert.equal(pair.mock.callCount(), 1);
    await flashing;

    assert.deepEqual([pair.mock.callCount(), flashHex.mock.callCount()], [1, 1]);
    assert.deepEqual(toasts(), { success: 1, error: 0, dismissed: 0 });
  });

  it("takes choosing no micro:bit for no error, and tells of one that does not connect", async () => {
    isPaired = false;
    const deploy = deployBy({ webUsb: true });
    pair.mock.mockImplementation(async () => false);
    await deploy.flash("small");
    assert.deepEqual(toasts(), { success: 0, error: 0, dismissed: 0 });

    pair.mock.mockImplementation(async () => {
      throw new Error("in use");
    });
    await deploy.flash("small");
    assert.deepEqual(toasts(), { success: 0, error: 1, dismissed: 0 });
    assert.equal(flashHex.mock.callCount(), 0);
    assert.equal(deploy.getFlashingBrainId(), undefined);
  });

  it("can be tried again after a drive that was not there", async () => {
    writeToDrive.mock.mockImplementationOnce(async () => {
      throw new FolderSessionError(FolderSessionErrorCode.REMOVABLE_VOLUME_NOT_FOUND, "not mounted");
    });
    const deploy = deployBy({ drive: true });
    await deploy.flash("small");
    assert.deepEqual(toasts(), { success: 0, error: 1, dismissed: 0 });

    await deploy.flash("small");
    assert.equal(toasts().success, 1);
  });

  it("of a brain that is gone writes nothing", async () => {
    const deploy = deployBy({ webUsb: true });
    await deploy.flash("gone");

    assert.equal(flashHex.mock.callCount(), 0);
    assert.equal(toasts().error, 1);
    assert.equal(deploy.getFlashingBrainId(), undefined);
  });
});

describe("the files of a brain", () => {
  it("are named after it, one for each format", async () => {
    const deploy = deployBy({});
    deploy.downloadHex("small");
    deploy.downloadProgram("small");
    await deploy.downloadSource("small");

    assert.deepEqual(downloads, ["Door-bell.hex", "Door-bell.mcprogram", "Door-bell.brain"]);
  });

  it("hold no firmware with a brain too big for the device, until the person asks for it", () => {
    deployBy({}).downloadHex("big");
    assert.deepEqual(downloads, []);

    pressToastAction();
    assert.deepEqual(downloads, ["Big.hex"]);
  });

  it("are none for a brain that is gone", async () => {
    const deploy = deployBy({});
    deploy.downloadHex("gone");
    deploy.downloadProgram("gone");
    await deploy.downloadSource("gone");

    assert.deepEqual(downloads, []);
    assert.equal(toasts().error, 3);
  });
});
