/**
 * The display and speaker calls of `ctx.microbit` made by a TypeScript tile
 * follow the newness of the rule that runs the tile, as the actuator tiles do: a
 * draw, a text, a sound or a tone of a rule that is new takes the output from
 * whoever holds it, and one of any other rule is dropped while the output is
 * held. `ctx.microbit.display.clear()` clears whatever rule calls it.
 *
 * A rule `on page entered` is new in the first think; a rule with an empty WHEN
 * never is. The calls of a synchronous tile run in the think its rule fires in.
 * The body of an `async` tile starts in the think after, and is as new as the
 * rule was when it fired until an await carries it into a later think.
 *
 * The serialized binaries and rendered traces are pinned beside this spec; the
 * C++ VM parity test (cpp/test/trace-parity.test.cpp) loads the same binaries,
 * replays the same number of thinks, and byte-compares.
 */

import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { CoreHostActions, mkSensorTileId } from "@wendoo/core/app";
import { BrainDef, type BrainPageDef, type BrainRuleDef } from "@wendoo/core/brain/model";
import { type LinkedBrainProgram, linkedBrainProgramToJson } from "@wendoo/core/runtime";
import { type AmbientFile, buildCompiledActionBundle, UserTileProject } from "@wendoo/ts-compiler";
import { TEST_PROJECT_NAMESPACE } from "@wendoo/ts-compiler/testing";
import { buildWodalProgramImage } from "../../../wendoo/build-kernel";
import { getWodalDeviceProfile, WodalDeviceProfileId } from "../../../wendoo/device-profile";
import { shouldWriteGolden } from "../../../wendoo/golden-regeneration";
import { serializeWodalProgramImageJson, type WodalProgramImage } from "../../../wendoo/program-image";
import { parseWodalProgramImageBytes, wodalProgramBytes } from "../../../wendoo/program-image-binary";
import { MicroBit } from "../microbit";
import { createMicroBitV2Environment } from "./environment";
import { ObservableTraceWriter, observableTraceVmEvents } from "./observable-trace";
import { WodalMicroBitRuntime } from "./runtime";

/** Milliseconds advanced per scheduled think. */
const TICK_ADVANCE_MS = 100;

/** Call drawing a picture with every pixel at `brightness`, for one second. */
function drawCall(brightness: number): string {
  const pixels = Array(25).fill(brightness).join(", ");
  return `ctx.microbit.display.drawImage({ width: 5, height: 5, pixels: Buffer.from([${pixels}]) });`;
}

/** Call drawing a picture with every pixel lit, for one second. */
const DRAW = drawCall(255);

/** Trace line of the picture {@link DRAW} shows. */
const DRAW_LINE = `port display draw 5 5 ${"ff".repeat(25)}`;

/** One root rule: what its tile runs, and whether the rule fires on page entry or always. */
interface RuleSpec {
  readonly when: "page entered" | "always";
  /** The one statement of a synchronous tile, or the calls an `async` tile awaits one after another. */
  readonly statement: string | readonly string[];
}

/** Source of an actuator that runs `statement`. */
function actuatorSource(name: string, statement: RuleSpec["statement"]): string {
  const [signature, body] =
    typeof statement === "string"
      ? ["onExecute(ctx: Context): void", statement]
      : ["async onExecute(ctx: Context): Promise<void>", statement.map((call) => `await ${call}`).join("\n    ")];
  return `import { Actuator, type Context, type Image } from "wendoo";

export default Actuator({
  name: "${name}",
  ${signature} {
    ${body}
  },
});
`;
}

function readText(relativePath: string): string {
  return readFileSync(fileURLToPath(new URL(relativePath, import.meta.url)), "utf8");
}

function wodalAmbientFiles(): readonly AmbientFile[] {
  return [
    {
      path: "wendoo.core.d.ts",
      content: readText("../../../../../../external/wendoo-lang/packages/core/lib/wendoo.core.d.ts"),
    },
    { path: "wendoo.codal.d.ts", content: readText("../../../../lib/wendoo.codal.d.ts") },
    {
      path: "wendoo.microbit-v2.d.ts",
      content: readText("../../../../targets/microbit-v2/lib/wendoo.microbit-v2.d.ts"),
    },
  ];
}

/** Compiles one tile per rule and builds the one-page brain that runs them, in order. */
function buildImage(rules: readonly RuleSpec[]): WodalProgramImage<LinkedBrainProgram> {
  const environment = createMicroBitV2Environment();
  const project = new UserTileProject({
    projectNamespace: TEST_PROJECT_NAMESPACE,
    ambientFiles: wodalAmbientFiles(),
    services: environment.brainServices,
  });
  project.setFiles(new Map(rules.map((rule, i) => [`tile-${i}.ts`, actuatorSource(`tile-${i}`, rule.statement)])));
  const compiled = project.compileAll();
  assert.equal(compiled.tsErrors.size, 0, JSON.stringify([...compiled.tsErrors]));
  const bundle = buildCompiledActionBundle(compiled, { services: environment.brainServices });
  assert.ok(bundle);
  environment.replaceActionBundle(bundle);
  const onPageEntered = environment.brainServices.edit.tiles.get(mkSensorTileId(CoreHostActions.OnPageEntered.key));
  assert.ok(onPageEntered);

  const brainDef = BrainDef.emptyBrainDef(environment.brainServices, "user-tile takeover brain");
  const page = brainDef.pages().get(0)! as BrainPageDef;
  rules.forEach((spec, i) => {
    const rule = (i === 0 ? page.children().get(0)! : page.appendNewRule()) as BrainRuleDef;
    if (spec.when === "page entered") {
      rule.when().appendTile(onPageEntered);
    }
    const tile = bundle.tiles.find((candidate) => candidate.metadata?.label === `tile-${i}`);
    assert.ok(tile, `tile-${i} should be in the bundle`);
    rule.do().appendTile(tile);
  });
  const built = buildWodalProgramImage({
    brainDef,
    environment,
    deviceProfile: getWodalDeviceProfile(WodalDeviceProfileId.MICROBIT_V2),
  });
  if (!built.ok) {
    assert.fail(`expected a successful build: ${JSON.stringify(built.errors)}`);
  }
  return built.image;
}

/** Runs the committed binary for `thinks` thinks and renders the trace, with one line per call a port accepted. */
function runTrace(bin: Uint8Array, thinks: number): string {
  const environment = createMicroBitV2Environment();
  const profile = getWodalDeviceProfile(WodalDeviceProfileId.MICROBIT_V2);
  const decoded = parseWodalProgramImageBytes(
    bin,
    WodalDeviceProfileId.MICROBIT_V2,
    environment.brainServices.runtime.types
  );
  const writer = new ObservableTraceWriter({ profileId: profile.numericProfileId, precision: profile.numberPrecision });
  const microbit = new MicroBit();
  const runtime = new WodalMicroBitRuntime({ environment, microbit, vmEvents: observableTraceVmEvents(writer) });
  assert.deepEqual(runtime.loadWodalProgramImage(profile.createProgramImage(decoded.program)), { ok: true });

  const { display, speaker } = microbit;
  const paintFrame = display.paintFrame.bind(display);
  display.paintFrame = (image) => {
    writer.displayDraw(image.width, image.height, image.frame);
    paintFrame(image);
  };
  const scrollText = display.scrollText.bind(display);
  display.scrollText = (text, durationMs, requestTime, onEnd) => {
    if (!display.isBusy()) {
      writer.displayScroll(text);
    }
    scrollText(text, durationMs, requestTime, onEnd);
  };
  const clear = display.clear.bind(display);
  display.clear = () => {
    writer.displayClear();
    clear();
  };
  const playSoundEmoji = speaker.playSoundEmoji.bind(speaker);
  speaker.playSoundEmoji = (name, requestTime, onEnd) => {
    if (!speaker.isBusy()) {
      writer.speakerPlay(name);
    }
    playSoundEmoji(name, requestTime, onEnd);
  };
  const playTone = speaker.playTone.bind(speaker);
  speaker.playTone = (command, requestTime, onEnd) => {
    if (!speaker.isBusy()) {
      writer.speakerTone(command);
    }
    playTone(command, requestTime, onEnd);
  };

  for (let think = 1; think <= thinks; think++) {
    writer.tick(think, think * TICK_ADVANCE_MS, think === 1 ? 0 : TICK_ADVANCE_MS);
    runtime.tick(TICK_ADVANCE_MS);
  }
  return writer.render();
}

/** Pins the golden triple of a fixture and returns the port lines of each think. */
function runFixture(name: string, rules: readonly RuleSpec[], thinks: number): string[][] {
  const path = (extension: string): string =>
    fileURLToPath(new URL(`./__fixtures__/${name}.${extension}`, import.meta.url));
  const jsonPath = path("mcprogram");
  if (!existsSync(jsonPath)) {
    const image = buildImage(rules);
    writeFileSync(
      jsonPath,
      serializeWodalProgramImageJson({ ...image, program: linkedBrainProgramToJson(image.program) })
    );
  }
  const generated = wodalProgramBytes(new Uint8Array(readFileSync(jsonPath)));
  if (shouldWriteGolden(path("mcprogram.bin"))) {
    writeFileSync(path("mcprogram.bin"), generated);
  }
  const bin = new Uint8Array(readFileSync(path("mcprogram.bin")));
  assert.deepEqual(bin, generated, `${name}.mcprogram.bin is not byte-stable`);

  const trace = runTrace(bin, thinks);
  assert.ok(!trace.includes("\nfault "));
  if (shouldWriteGolden(path("ticks.trace"))) {
    writeFileSync(path("ticks.trace"), trace);
  }
  assert.equal(readFileSync(path("ticks.trace"), "utf8"), trace, `${name}.ticks.trace is not byte-stable`);

  const perThink: string[][] = [];
  for (const line of trace.split("\n")) {
    if (line.startsWith("tick ")) {
      perThink.push([]);
    } else if (line.startsWith("port ")) {
      perThink[perThink.length - 1]!.push(line);
    }
  }
  return perThink;
}

test("a draw and a text from new rules take the display; one from a rule that always runs is dropped", () => {
  const ports = runFixture(
    "user-tile-takeover-display",
    [
      { when: "always", statement: `ctx.microbit.display.scrollText("hold");` },
      { when: "page entered", statement: DRAW },
      { when: "page entered", statement: `ctx.microbit.display.scrollText("hi");` },
      { when: "always", statement: DRAW },
    ],
    3
  );
  assert.deepEqual(ports, [['port display scroll "hold"', DRAW_LINE, 'port display scroll "hi"'], [], []]);
});

test("a sound and a tone from new rules take the speaker; one from a rule that always runs is dropped", () => {
  const ports = runFixture(
    "user-tile-takeover-speaker",
    [
      { when: "always", statement: "ctx.microbit.audio.playTone(440);" },
      { when: "page entered", statement: `ctx.microbit.audio.playSound("happy");` },
      { when: "page entered", statement: "ctx.microbit.audio.playTone(880);" },
      { when: "always", statement: `ctx.microbit.audio.playSound("sad");` },
    ],
    3
  );
  assert.deepEqual(ports, [
    [
      "port speaker tone triangle 43dc0000 1f4 3f800000",
      'port speaker play "happy"',
      "port speaker tone triangle 445c0000 1f4 3f800000",
    ],
    [],
    [],
  ]);
});

test("display.clear() clears a display another rule holds, whatever rule calls it", () => {
  const ports = runFixture(
    "user-tile-takeover-clear",
    [
      { when: "page entered", statement: DRAW },
      { when: "always", statement: "ctx.microbit.display.clear();" },
    ],
    2
  );
  assert.deepEqual(ports, [[DRAW_LINE, "port display clear"], ["port display clear"]]);
});

test("an async tile of a new rule takes the display with its first draw and not with one after an await", () => {
  const ports = runFixture(
    "user-tile-takeover-async-display",
    [
      { when: "always", statement: `ctx.microbit.display.scrollText("hold");` },
      { when: "page entered", statement: [DRAW, drawCall(9)] },
      { when: "page entered", statement: [`ctx.microbit.display.scrollText("hi");`] },
    ],
    4
  );
  // The text cuts off the first draw, whose tile goes on in think 3 and finds
  // the display held.
  assert.deepEqual(ports, [['port display scroll "hold"'], [DRAW_LINE, 'port display scroll "hi"'], [], []]);
});

test("an async tile of a new rule takes the speaker; one of a rule that always runs does not", () => {
  // In think 2 the bodies run in the order of their rules: one that is not new,
  // two that are, and one that is not.
  const ports = runFixture(
    "user-tile-takeover-async-speaker",
    [
      { when: "always", statement: "ctx.microbit.audio.playTone(440);" },
      { when: "always", statement: ["ctx.microbit.audio.playTone(330);"] },
      {
        when: "page entered",
        statement: [`ctx.microbit.audio.playSound("happy");`, `ctx.microbit.audio.playSound("sad");`],
      },
      { when: "page entered", statement: ["ctx.microbit.audio.playTone(880);"] },
      { when: "always", statement: ["ctx.microbit.audio.playTone(220);"] },
    ],
    4
  );
  assert.deepEqual(ports, [
    ["port speaker tone triangle 43dc0000 1f4 3f800000"],
    ['port speaker play "happy"', "port speaker tone triangle 445c0000 1f4 3f800000"],
    [],
    [],
  ]);
});
