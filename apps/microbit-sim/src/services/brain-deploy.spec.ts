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
let pair: ReturnType<typeof mock.fn<() => Promise<void>>>;
let flashHex: ReturnType<typeof mock.fn<(hex: string) => Promise<void>>>;
/** How often each sort of toast was raised. */
let toasts: () => { success: number; error: number; dismissed: number };
/** Presses the button of the last toast that told of an error. Fails where it has none. */
let pressToastAction: () => void;

beforeEach(() => {
  downloads = [];
  writeToDrive = mock.fn(async () => {});
  pair = mock.fn(async () => {});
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
    { pair, flashHex },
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
      await deployBy({ drive, webUsb: true }).flash("big");
      assert.equal(target.mock.callCount(), 0);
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
    await deployBy({ webUsb: true }).flash("small");

    assert.deepEqual(toasts(), { success: 0, error: 1, dismissed: 0 });
  });

  it("writes one brain at a time to the drive, and says which", async () => {
    let finish = () => {};
    writeToDrive.mock.mockImplementation(() => new Promise((resolve) => (finish = resolve)));
    const deploy = deployBy({ drive: true });
    const told: (string | undefined)[] = [];
    deploy.subscribe(() => told.push(deploy.getWritingBrainId()));
    const first = deploy.flash("small");
    await deploy.flash("small");
    assert.equal(writeToDrive.mock.callCount(), 1);
    assert.equal(writeToDrive.mock.calls[0]!.arguments[0], "Door-bell.hex");

    finish();
    await first;
    assert.deepEqual(told, ["small", undefined]);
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
    await deployBy({ webUsb: true }).flash("gone");

    assert.equal(flashHex.mock.callCount(), 0);
    assert.equal(toasts().error, 1);
  });
});

describe("connecting", () => {
  it("tells of a micro:bit chosen, and takes choosing none for no error", async () => {
    const deploy = deployBy({ webUsb: true });
    await deploy.connect();
    pair.mock.mockImplementation(async () => {
      throw new Error("no device");
    });
    await deploy.connect();

    assert.deepEqual(toasts(), { success: 1, error: 0, dismissed: 0 });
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
