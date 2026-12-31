/**
 * The ways a brain leaves the app, with a stand-in for the micro:bit, for the
 * MICROBIT drive and for the browser's download. The builds and the patched
 * firmware are real.
 */

import "./test-only-vite-modules";
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { DeviceError, type DeviceErrorCode } from "@microbit/microbit-connection";
import { FolderSessionError, FolderSessionErrorCode } from "@wendoo/bridge-app";
import { BrainDef, logger, mkSensorTileId } from "@wendoo/core/app";
import type { BrainPageDef } from "@wendoo/core/brain/model";
import { toast } from "@wendoo/ui";
import { getWodalDeviceProfile, WodalDeviceProfileId } from "@wendoo/wodal";
import { createMicroBitV2Environment, MicroBitV2HostActions } from "@wendoo/wodal/targets/microbit-v2";

import type { FlashTeller } from "./brain-deploy";
import type { MicrobitFlasher } from "./microbit-flasher";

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

type Flasher = Pick<MicrobitFlasher, "flashHex">;

/** The names of the files downloaded. */
let downloads: string[];
let writeToDrive: ReturnType<typeof mock.fn<(filename: string, hex: string) => Promise<void>>>;
/** Whether a micro:bit is connected. */
let isPaired: boolean;
let pair: ReturnType<typeof mock.fn<() => Promise<boolean>>>;
let flashHex: ReturnType<typeof mock.fn<Flasher["flashHex"]>>;
/** How often each sort of toast was raised. */
let toasts: () => { loading: number; success: number; error: number; plain: number };
/** What the last toast of an error says. */
let lastError: () => string;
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
  const loading = mock.method(toast, "loading", () => 1);
  const plainBefore = toast.getHistory().length;
  mock.method(logger, "warn", () => {});
  mock.timers.enable({ apis: ["setTimeout"] });
  toasts = () => ({
    loading: loading.mock.callCount(),
    success: success.mock.callCount(),
    error: error.mock.callCount(),
    plain: toast.getHistory().length - plainBefore,
  });
  lastError = () => String((error.mock.calls[error.mock.callCount() - 1]!.arguments as unknown[])[0]);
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
  mock.timers.reset();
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

/** Each state of the flash that `deploy` tells from now on: its step or percentage, or "none". */
function statesOf(deploy: InstanceType<typeof BrainDeploy>): (string | number)[] {
  const told: (string | number)[] = [];
  deploy.subscribe(() => {
    const state = deploy.getFlashState();
    told.push(state === undefined ? "none" : (state.step === "working" && state.percentage) || state.step);
  });
  return told;
}

const NONE = { loading: 0, success: 0, error: 0, plain: 0 };

describe("a flash", () => {
  /** Reports each of `percentages`, as the connection does. */
  const reports =
    (...percentages: number[]): Flasher["flashHex"] =>
    async (_hex, onProgress) => {
      for (const percentage of percentages) {
        onProgress?.(percentage);
      }
    };

  it("writes the brain's firmware to the connected micro:bit, and tells each whole percentage once", async () => {
    flashHex.mock.mockImplementation(reports(1, 1.2, 40.4, 40.3, 100));
    const deploy = deployBy({ webUsb: true });
    const states = statesOf(deploy);
    await deploy.flash("small", "button");

    assert.equal(flashHex.mock.callCount(), 1);
    assert.match(flashHex.mock.calls[0]!.arguments[0], /^:/);
    assert.deepEqual(states, ["working", 1, 40, 100, "done"]);
    assert.equal(deploy.getFlashState()?.brainId, "small");
    assert.deepEqual(toasts(), NONE);
  });

  it("asks for a micro:bit first where none is connected, at once in the press, and then writes to it", async () => {
    isPaired = false;
    const deploy = deployBy({ webUsb: true });
    const states = statesOf(deploy);
    const flashing = deploy.flash("small", "button");
    assert.equal(pair.mock.callCount(), 1);
    await flashing;

    assert.deepEqual([pair.mock.callCount(), flashHex.mock.callCount()], [1, 1]);
    assert.deepEqual(states, ["choosing", "working", "done"]);
    assert.deepEqual(toasts(), NONE);
  });

  it("goes to the drive without a percentage, in a file named after the brain", async () => {
    const deploy = deployBy({ drive: true });
    const states = statesOf(deploy);
    await deploy.flash("small", "button");

    assert.equal(writeToDrive.mock.calls[0]!.arguments[0], "Door-bell.hex");
    assert.deepEqual(states, ["working", "done"]);
    assert.deepEqual(toasts(), NONE);
  });

  for (const drive of [false, true]) {
    it(`is told in a toast where that is asked for, ${drive ? "to the drive" : "over USB"}`, async () => {
      flashHex.mock.mockImplementation(reports(50));
      await deployBy({ drive, webUsb: true }).flash("small", "toast");
      assert.deepEqual(toasts(), { ...NONE, loading: drive ? 1 : 2, success: 1 });
    });

    for (const teller of ["button", "toast"] satisfies FlashTeller[]) {
      it(`refuses a brain too big for the device, until the person asks for it, ${drive ? "to the drive" : "over USB"}, told by a ${teller}`, async () => {
        const target = drive ? writeToDrive : flashHex;
        const deploy = deployBy({ drive, webUsb: true });
        await deploy.flash("big", teller);
        assert.equal(target.mock.callCount(), 0);
        assert.equal(deploy.getFlashState(), undefined);
        assert.deepEqual(toasts(), { ...NONE, error: 1 });

        pressToastAction();
        await settle();
        assert.equal(target.mock.callCount(), 1);
        assert.equal(deploy.getFlashState()?.step, "done");
        const isInToast = teller === "toast" ? 1 : 0;
        assert.deepEqual(toasts(), { ...NONE, loading: isInToast, success: isInToast, error: 1 });
      });
    }
  }

  it("is done for a moment", async () => {
    const deploy = deployBy({ webUsb: true });
    await deploy.flash("small", "button");
    mock.timers.tick(2400);
    assert.equal(deploy.getFlashState()?.step, "done");
    mock.timers.tick(200);
    assert.equal(deploy.getFlashState(), undefined);
  });

  it("can begin while another is done, whose moment then ends nothing", async () => {
    const deploy = deployBy({ webUsb: true });
    await deploy.flash("small", "button");
    mock.timers.tick(2400);
    const states = statesOf(deploy);
    await deploy.flash("small", "button");
    mock.timers.tick(200);
    assert.deepEqual(states, ["working", "done"]);

    await deploy.flash("big", "button");
    assert.equal(deploy.getFlashState(), undefined);
  });

  it("takes choosing no micro:bit for no error", async () => {
    isPaired = false;
    pair.mock.mockImplementation(async () => false);
    const deploy = deployBy({ webUsb: true });
    const states = statesOf(deploy);
    await deploy.flash("small", "button");

    assert.deepEqual(states, ["choosing", "none"]);
    assert.deepEqual(toasts(), NONE);
    assert.equal(flashHex.mock.callCount(), 0);
  });

  const failures = {
    "as a micro:bit is connected": ["choosing", "none"],
    "in the transfer": ["working", "none"],
    "at a percentage": ["working", 62, "none"],
  };
  for (const [when, expected] of Object.entries(failures)) {
    for (const teller of ["button", "toast"] satisfies FlashTeller[]) {
      it(`that fails ${when} is told in a toast, begun by a ${teller}, and leaves the way free`, async () => {
        const fail = async () => {
          throw new Error("unplugged");
        };
        isPaired = when !== "as a micro:bit is connected";
        pair.mock.mockImplementation(fail);
        flashHex.mock.mockImplementation(async (_hex, onProgress) => {
          if (when === "at a percentage") {
            onProgress?.(62);
          }
          await fail();
        });
        const deploy = deployBy({ webUsb: true });
        const states = statesOf(deploy);
        await deploy.flash("small", teller);

        assert.deepEqual(states, expected);
        const { success, error } = toasts();
        assert.deepEqual([success, error], [0, 1]);
      });
    }
  }

  it("has advice of its own for the failures a person can do something about, and else the reason given", async () => {
    const reason = "transfer 0x3f";
    const codes: Record<DeviceErrorCode, boolean> = {
      "device-disconnected": true,
      "timeout-error": true,
      "reconnect-microbit": true,
      "clear-connect": true,
      "update-req": true,
      "no-device-selected": false,
      "background-comms-error": false,
      "service-missing": false,
    };
    for (const [code, hasAdvice] of Object.entries(codes) as [DeviceErrorCode, boolean][]) {
      flashHex.mock.mockImplementation(async () => {
        throw new DeviceError({ code, message: reason });
      });
      await deployBy({ webUsb: true }).flash("small", "button");
      assert.equal(lastError().includes(reason), !hasAdvice, code);
    }
  });

  it("can be tried again after a drive that was not there", async () => {
    const reason = "not mounted";
    writeToDrive.mock.mockImplementationOnce(async () => {
      throw new FolderSessionError(FolderSessionErrorCode.REMOVABLE_VOLUME_NOT_FOUND, reason);
    });
    const deploy = deployBy({ drive: true });
    await deploy.flash("small", "button");
    assert.deepEqual(toasts(), { ...NONE, error: 1 });
    assert.ok(!lastError().includes(reason));
    assert.equal(deploy.getFlashState(), undefined);

    await deploy.flash("small", "button");
    assert.equal(deploy.getFlashState()?.step, "done");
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

      const first = deploy.flash("small", "button");
      const state = deploy.getFlashState();
      assert.equal(state?.brainId, "small");
      await deploy.flash("small", "button");
      await deploy.flash("big", "button");
      assert.equal(slow.mock.callCount(), 1);
      assert.equal(deploy.getFlashState(), state);
      finish();
      await first;
      assert.equal(target.mock.callCount(), 1);

      await deploy.flash("small", "button");
      assert.equal(target.mock.callCount(), 2);
    });
  }

  it("of a brain that is gone writes nothing", async () => {
    const deploy = deployBy({ webUsb: true });
    await deploy.flash("gone", "button");

    assert.equal(flashHex.mock.callCount(), 0);
    assert.equal(toasts().error, 1);
    assert.equal(deploy.getFlashState(), undefined);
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
    assert.equal(toasts().plain, 0);
  });

  it("are followed by what to do with them where that is asked for, for a brain too big as well", () => {
    const deploy = deployBy({});
    deploy.downloadHex("small", true);
    assert.equal(toasts().plain, 1);

    deploy.downloadHex("big", true);
    assert.equal(toasts().plain, 1);
    pressToastAction();
    assert.deepEqual([downloads.length, toasts().plain], [2, 2]);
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
