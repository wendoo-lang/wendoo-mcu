import assert from "node:assert/strict";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { BrainTileLiteralDef, CoreTypeIds, mkActuatorTileId, mkParameterTileId } from "@wendoo/core/app";
import { BrainDef, type BrainPageDef, type BrainRuleDef } from "@wendoo/core/brain/model";
import type { LinkedBrainProgram } from "@wendoo/core/runtime";
import { createMicroBitV2Environment } from "../targets/microbit-v2/wendoo/environment";
import { MicroBitV2HostActions, WodalMicroBitV2ParameterId } from "../targets/microbit-v2/wendoo/tile-ids";
import { buildWodalProgramImage } from "./build-kernel";
import { getWodalDeviceProfile } from "./device-profile";
import { WodalDeviceProfileId } from "./device-profile-id";
import { createWodalEnvironment } from "./environment";
import { type FirmwareMetadata, ON_FLASH_FORMAT_VERSION, ON_FLASH_REGION_MAGIC_HEX } from "./firmware-metadata";
import { shouldWriteGolden } from "./golden-regeneration";
import type { WodalProgramImage } from "./program-image";
import { parseWodalProgramImageBytes } from "./program-image-binary";
import {
  checkDeviceStartupFit,
  DEVICE_STARTUP_ARENA_EXCEEDED,
  DEVICE_STARTUP_FIBER_CAP_EXCEEDED,
  vmArenaLoadFootprint,
} from "./vm-arena-footprint";

const FIXTURES_DIR = fileURLToPath(new URL("../targets/microbit-v2/wendoo/__fixtures__/", import.meta.url));

const BASE_METADATA: FirmwareMetadata = {
  schemaVersion: 1,
  regionOffset: 0x32000,
  regionSize: 0x4c000,
  regionMagic: ON_FLASH_REGION_MAGIC_HEX,
  onFlashFormatVersion: ON_FLASH_FORMAT_VERSION,
};

function loadFixtureProgram(name: string): LinkedBrainProgram {
  const typeRegistry = createWodalEnvironment(WodalDeviceProfileId.MICROBIT_V2).brainServices.runtime.types;
  const bytes = new Uint8Array(readFileSync(join(FIXTURES_DIR, `${name}.mcprogram.bin`)));
  return parseWodalProgramImageBytes(bytes, WodalDeviceProfileId.MICROBIT_V2, typeRegistry).program;
}

function fixtureImage(name: string): WodalProgramImage<LinkedBrainProgram> {
  return getWodalDeviceProfile(WodalDeviceProfileId.MICROBIT_V2).createProgramImage(loadFixtureProgram(name));
}

/** Builds a one-page brain whose page has `rootRules` root rules, each setting one pixel. */
function rootRulesImage(rootRules: number): WodalProgramImage<LinkedBrainProgram> {
  const env = createMicroBitV2Environment();
  const tiles = env.brainServices.edit.tiles;
  const setPixel = tiles.get(mkActuatorTileId(MicroBitV2HostActions.DisplaySetPixel.key));
  const xParam = tiles.get(mkParameterTileId(WodalMicroBitV2ParameterId.X));
  const yParam = tiles.get(mkParameterTileId(WodalMicroBitV2ParameterId.Y));
  assert.ok(setPixel && xParam && yParam);
  const brainDef = BrainDef.emptyBrainDef(env.brainServices, "root rules brain");
  const page = brainDef.pages().get(0)! as BrainPageDef;
  for (let r = 0; r < rootRules; r++) {
    const rule = (r === 0 ? page.children().get(0)! : page.appendNewRule()) as BrainRuleDef;
    rule.do().appendTile(setPixel);
    rule.do().appendTile(xParam);
    const x = new BrainTileLiteralDef(CoreTypeIds.Number, r % 5, {}, env.brainServices);
    brainDef.catalog().registerTileDef(x);
    rule.do().appendTile(x);
    rule.do().appendTile(yParam);
    const y = new BrainTileLiteralDef(CoreTypeIds.Number, Math.floor(r / 5) % 5, {}, env.brainServices);
    brainDef.catalog().registerTileDef(y);
    rule.do().appendTile(y);
  }
  const built = buildWodalProgramImage({
    brainDef,
    environment: env,
    deviceProfile: getWodalDeviceProfile(WodalDeviceProfileId.MICROBIT_V2),
  });
  if (!built.ok) {
    assert.fail(`expected a successful build: ${JSON.stringify(built.errors)}`);
  }
  return built.image;
}

function footprintGolden(program: LinkedBrainProgram): string {
  const footprint = vmArenaLoadFootprint(program);
  return (
    `imageBytes ${footprint.imageBytes}\n` +
    `startupTableBytes ${footprint.startupTableBytes}\n` +
    `rootFibers ${footprint.rootFibers}\n`
  );
}

test("every microbit-v2 fixture's committed VM arena footprint golden is byte-stable", () => {
  const names = readdirSync(FIXTURES_DIR)
    .filter((file) => file.endsWith(".mcprogram.bin"))
    .map((file) => file.slice(0, -".mcprogram.bin".length))
    .sort();
  assert.ok(names.length > 0);
  for (const name of names) {
    const generated = footprintGolden(loadFixtureProgram(name));
    const goldenPath = join(FIXTURES_DIR, `${name}.vm-footprint`);
    if (shouldWriteGolden(goldenPath)) {
      writeFileSync(goldenPath, generated);
    }
    assert.equal(readFileSync(goldenPath, "utf8"), generated, `${name}.vm-footprint is not byte-stable`);
  }
});

// Arena bytes in use after `HostLoop::startup()`, measured on a micro:bit v2
// running the 64 KiB-arena firmware with a heap-probe sampler. That firmware
// bound every startup table but the two newness tables.
const HARDWARE_MEASURED_STARTUP_BYTES: ReadonlyArray<readonly [string, number]> = [
  ["user-tile-play-sound-all", 4844],
  ["then-chain-parked-links", 10500],
];

/** Arena bytes per function of the two newness tables. */
const NEWNESS_BYTES_PER_FUNCTION = 1 + 4;

test("the footprint never exceeds the startup arena use measured on hardware", () => {
  for (const [name, measured] of HARDWARE_MEASURED_STARTUP_BYTES) {
    const program = loadFixtureProgram(name);
    const footprint = vmArenaLoadFootprint(program);
    const used = measured + program.program.functions.size() * NEWNESS_BYTES_PER_FUNCTION;
    assert.ok(footprint.totalBytes <= used, `${name}: ${footprint.totalBytes} > ${used}`);
    assert.ok(footprint.rootFibers > 0);
  }
});

test("a startup fit check passes at exactly the arena size and fails one byte below it", () => {
  const image = fixtureImage("then-chain-parked-links");
  const required = vmArenaLoadFootprint(image.program).totalBytes;

  assert.deepEqual(checkDeviceStartupFit(image, { ...BASE_METADATA, vmArenaBytes: required }), { ok: true });

  const tooSmall = checkDeviceStartupFit(image, { ...BASE_METADATA, vmArenaBytes: required - 1 });
  assert.equal(tooSmall.ok, false);
  if (tooSmall.ok || tooSmall.error.code !== DEVICE_STARTUP_ARENA_EXCEEDED) {
    assert.fail("expected an arena error");
  }
  assert.equal(tooSmall.error.requiredBytes, required);
  assert.equal(tooSmall.error.arenaBytes, required - 1);
});

test("a startup fit check skips the arena when the firmware metadata reports no arena size", () => {
  assert.deepEqual(checkDeviceStartupFit(fixtureImage("then-chain-parked-links"), BASE_METADATA), { ok: true });
});

test("a first page with more root rules than the fiber cap fails the startup fit check", () => {
  const maxFibers = getWodalDeviceProfile(WodalDeviceProfileId.MICROBIT_V2).maxFibers;

  // At the cap, the fiber rule passes; with no arena size reported, the brain fits.
  assert.deepEqual(checkDeviceStartupFit(rootRulesImage(maxFibers), BASE_METADATA), { ok: true });

  const overCap = checkDeviceStartupFit(rootRulesImage(maxFibers + 1), BASE_METADATA);
  assert.equal(overCap.ok, false);
  if (overCap.ok || overCap.error.code !== DEVICE_STARTUP_FIBER_CAP_EXCEEDED) {
    assert.fail("expected a fiber-cap error");
  }
  assert.equal(overCap.error.rootFibers, maxFibers + 1);
  assert.equal(overCap.error.maxFibers, maxFibers);
});

test("only the first page's root rules count as startup fibers", () => {
  const program = loadFixtureProgram("then-page-reentry");
  const footprint = vmArenaLoadFootprint(program);
  assert.ok(program.pages.size() > 1);
  assert.equal(footprint.rootFibers, program.pages.get(0).rootRuleFuncIds.size());
});
