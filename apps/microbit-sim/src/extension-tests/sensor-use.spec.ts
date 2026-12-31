/**
 * Which sensors of the board a brain uses, from its tiles' capability bits: in
 * the projects the app ships, in the tiles of the published libraries, and in
 * tiles a person writes, over the environment and the compiler the app runs.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { before, describe, test } from "node:test";
import { BrainDef, brainHasCapability, type IBrainDef } from "@wendoo/core/app";
import { createMicroBitV2Environment, MicroBitV2CapabilityBits } from "@wendoo/wodal/targets/microbit-v2";
import {
  buildExtensionTestHarness,
  CUTEBOT_EXT_COORDINATE,
  type ExtensionTestHarness,
  YAHBOOM_GAMEPAD_EXT_COORDINATE,
} from "./extension-test-harness";

type Sensor = keyof typeof MicroBitV2CapabilityBits;

const SENSORS = Object.keys(MicroBitV2CapabilityBits) as Sensor[];

/** The sensors of each project's brains, by the name of its file in `projects/`. */
const PROJECTS: Readonly<Record<string, readonly Sensor[]>> = {
  "coin-toss": ["Motion"],
  "night-light": ["LightLevel"],
  heartbeat: [],
  "radio-doorbell": [],
  starter: [],
};

const READERS = `import { type Accelerometer, type Context } from "wendoo";

export function tiltOf(ctx: Context): number {
  return ctx.microbit.accelerometer.getPitch();
}

export function warmthOf(ctx: Context): number {
  return ctx.microbit.thermometer.getTemperature();
}

export function twice(value: number): number {
  return value * 2;
}

export class Lamp {
  constructor(private readonly ctx: Context) {}
  level(): number {
    return this.ctx.microbit.display.getLightLevel();
  }
}

export class Balance {
  constructor(private readonly held: Accelerometer) {}
  lean(): number {
    return this.held.getX();
  }
}
`;

/** Sensor tiles a person writes: the lines above the tile, the value it returns, and the sensors it uses. */
const WORKSPACE_TILES: Readonly<Record<string, { above?: string; value: string; uses: readonly Sensor[] }>> = {
  "motion directly": { value: "ctx.microbit.accelerometer.getGesture()", uses: ["Motion"] },
  "light directly": { value: "ctx.microbit.display.getLightLevel()", uses: ["LightLevel"] },
  "temperature directly": { value: "ctx.microbit.thermometer.getTemperature()", uses: ["Temperature"] },
  "a helper of another file": {
    above: 'import { tiltOf } from "./readers";',
    value: "tiltOf(ctx)",
    uses: ["Motion"],
  },
  "a class": { above: 'import { Lamp } from "./readers";', value: "new Lamp(ctx).level()", uses: ["LightLevel"] },
  "a held accelerometer": {
    above: 'import { Balance } from "./readers";',
    value: "new Balance(ctx.microbit.accelerometer).lean()",
    uses: ["Motion"],
  },
  "an import without a use of its readers": {
    above: 'import { twice } from "./readers";',
    value: "twice(ctx.microbit.buttonA.isPressed())",
    uses: [],
  },
};

function sourceOf(name: string): string {
  const { above = "", value } = WORKSPACE_TILES[name]!;
  return `import { type Context, Sensor } from "wendoo";
${above}

export default Sensor({
  name: ${JSON.stringify(name)},
  onExecute(ctx: Context): number {
    return ${value};
  },
});
`;
}

function sensorsOf(brain: IBrainDef): Sensor[] {
  return SENSORS.filter((name) => brainHasCapability(brain, MicroBitV2CapabilityBits[name]));
}

describe("the sensors a brain uses", () => {
  for (const [file, sensors] of Object.entries(PROJECTS)) {
    test(`in the project ${file}`, () => {
      const env = createMicroBitV2Environment();
      const document = readFileSync(new URL(`../../projects/${file}.wendoo`, import.meta.url), "utf8");
      const brains = Object.values(JSON.parse(document).manifest.brains).map((brain) =>
        env.deserializeBrainJsonFromPlain(brain, file)
      );

      assert.ok(brains.length > 0);
      assert.deepEqual([...new Set(brains.flatMap((brain) => sensorsOf(brain)))], sensors);
    });
  }

  describe("in compiled tiles", () => {
    let harness: ExtensionTestHarness;

    before(() => {
      harness = buildExtensionTestHarness({
        install: [CUTEBOT_EXT_COORDINATE, YAHBOOM_GAMEPAD_EXT_COORDINATE],
        workspaceTiles: {
          "readers.ts": READERS,
          ...Object.fromEntries(Object.keys(WORKSPACE_TILES).map((name, i) => [`tile-${i}.ts`, sourceOf(name)])),
        },
      });
    });

    for (const [name, { uses }] of Object.entries(WORKSPACE_TILES)) {
      test(`of the workspace: ${name}`, () => {
        const brain = BrainDef.emptyBrainDef(harness.env.brainServices, "Brain");
        brain.pages().get(0).children().get(0).when().appendTile(harness.userTile(name));

        assert.deepEqual(sensorsOf(brain), uses);
      });
    }

    for (const coordinate of [CUTEBOT_EXT_COORDINATE, YAHBOOM_GAMEPAD_EXT_COORDINATE]) {
      test(`of ${coordinate}: none`, () => {
        const tiles = harness.bundle.tiles.filter((tile) => tile.provenance?.owners.includes(coordinate));

        assert.ok(tiles.some(({ kind }) => kind === "sensor" || kind === "actuator"));
        for (const tile of tiles) {
          assert.deepEqual(
            SENSORS.filter((sensor) => tile.capabilities().get(MicroBitV2CapabilityBits[sensor]) !== 0),
            [],
            tile.tileId
          );
        }
      });
    }
  });
});
