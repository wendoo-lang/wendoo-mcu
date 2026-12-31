import { readProjectDocument } from "@wendoo/app-host";
import { mkSensorTileId, type WendooEnvironment } from "@wendoo/core/app";
import type { IBrainDef } from "@wendoo/core/brain";
import type { BrainTileLiteralDef } from "@wendoo/core/brain/tiles";
import { imageGridBytes, type WodalDeviceProfile } from "@wendoo/wodal";
import { MicroBitV2HostActions } from "@wendoo/wodal/targets/microbit-v2";
import type { BoardInput } from "@/components/microbit-board/board-holds";
import { ledsOfArt } from "@/components/microbit-board/led-art";
import { name as appName } from "../../package.json";
import { type MicrobitSimFleet, SIMULATOR_STATE_KEY, translateMicrobitSimAppChunk } from "./project-io";
import { MicrobitSimulator, type SimulatorInstance } from "./simulator";

/** The input each button sensor's tile reads, by tile id. */
const kInputOfTile: Readonly<Record<string, BoardInput>> = {
  [mkSensorTileId(MicroBitV2HostActions.ButtonA.key)]: "A",
  [mkSensorTileId(MicroBitV2HostActions.ButtonB.key)]: "B",
  [mkSensorTileId(MicroBitV2HostActions.ButtonLogo.key)]: "logo",
};

/** A left arrow, which points at button A: the brightness of the 25 LEDs, row by row from the top left. */
export const kArrowToButtonA = ledsOfArt("..#.. .#... ##### .#... ..#..");

/** How long a rule stays lit after its button comes up, in milliseconds. */
const kLitAfterReleaseMs = 1000;

/** A rule as its brain stores it, by the ids of its tiles. */
interface StoredRule {
  readonly when: readonly string[];
  readonly do: readonly string[];
}

/** A rule of the bench's brain. */
export interface BenchRule {
  /** Its place on the page, counted from 1. */
  readonly number: number;
  /** The rule as its brain stores it, which a `brain` fence takes as it is. */
  readonly stored: StoredRule;
  /** The input its WHEN side reads, or undefined when it reads none. */
  readonly input: BoardInput | undefined;
}

/** What the bench runs and shows. Made by {@link readBenchProgram}. */
export interface BenchProgram {
  readonly brainId: string;
  /** The brain as the document stores it. */
  readonly brain: unknown;
  /** The rules on the first page of the brain, in order. */
  readonly rules: readonly BenchRule[];
}

/** Reads the brain on the first micro:bit of a `.wendoo` document, given as text. Throws when there is none. */
export function readBenchProgram(document: string): BenchProgram {
  const { content } = readProjectDocument(document, appName, { appChunkCallback: translateMicrobitSimAppChunk });
  const { order, flash } = JSON.parse(content?.appData[SIMULATOR_STATE_KEY] ?? "{}") as Partial<MicrobitSimFleet>;
  const brainId = flash?.[order?.[0] ?? ""];
  const brains = JSON.parse(content?.appData.brains ?? "{}") as Record<string, { pages: { rules: StoredRule[] }[] }>;
  const brain = brainId === undefined ? undefined : brains[brainId];
  if (brainId === undefined || !brain) {
    throw new Error("the document has no micro:bit with a brain");
  }
  const rules = brain.pages[0]?.rules ?? [];
  return {
    brainId,
    brain,
    rules: rules.map((stored, i) => ({
      number: i + 1,
      stored,
      input: stored.when.map((tileId) => kInputOfTile[tileId]).find((input) => input !== undefined),
    })),
  };
}

/** The pictures that the rules on the first page of `brain` draw, 25 LEDs each, in order. Undefined for a rule with none. */
function picturesOf(brain: IBrainDef): (readonly number[] | undefined)[] {
  const rules = brain.pages().at(0)?.children().toArray() ?? [];
  return rules.map((rule) =>
    rule
      .do()
      .tiles()
      .toArray()
      .map((tile) => (tile.kind === "literal" ? imageGridBytes((tile as BrainTileLiteralDef).value) : undefined))
      .find((picture) => picture !== undefined)
  );
}

/**
 * The micro:bit of the home screen: a simulator of its own that runs a
 * {@link BenchProgram}. It stands still until {@link setRunning}, shows
 * {@link kArrowToButtonA} until the brain draws, and stores nothing. Call
 * {@link dispose} when done with it.
 */
export class HomeBench {
  private readonly program: BenchProgram;
  private readonly simulator: MicrobitSimulator;
  private readonly device: SimulatorInstance;
  private readonly listeners = new Set<() => void>();
  private leds: readonly number[] = kArrowToButtonA;
  private litInputs: ReadonlySet<BoardInput> = new Set();
  private readonly fading = new Map<BoardInput, ReturnType<typeof setTimeout>>();
  /** The inputs that went down since the last frame. */
  private readonly pressed = new Set<BoardInput>();
  /** The inputs of `pressed` that came up again. The device lets them up after the next frame, so that its brain sees them down. */
  private readonly releasing = new Set<BoardInput>();
  private readonly pictures: readonly (readonly number[] | undefined)[];
  private shownRule: BenchRule | undefined;

  /** Builds and loads the program. Throws when it does not build or load. */
  constructor(environment: WendooEnvironment, deviceProfile: WodalDeviceProfile, program: BenchProgram) {
    this.program = program;
    this.simulator = new MicrobitSimulator(environment);
    const [device] = this.simulator.getInstances();
    this.device = device!;
    // Deserializing migrates the JSON it is given in place.
    const brainDef = environment.deserializeBrainJsonFromPlain(structuredClone(program.brain), "home-bench");
    this.pictures = picturesOf(brainDef);
    this.simulator.flash(this.device.id, { brainDef, environment, deviceProfile }, program.brainId);
    const { flashState } = this.device;
    if (flashState.status !== "loaded") {
      throw new Error(
        `the bench's brain did not load: ${flashState.status === "failed" ? flashState.errors[0]?.code : ""}`
      );
    }
    this.device.microbit.display.paintFrame({ frame: kArrowToButtonA, width: 5, height: 5 });
    this.simulator.subscribeToFrame(() => this.takeFrame());
  }

  /** Puts an input of the micro:bit down or lets it up, whether or not the bench is running. */
  setInput = (input: BoardInput, down: boolean): void => {
    clearTimeout(this.fading.get(input));
    if (down) {
      this.setDeviceInput(input, true);
      this.pressed.add(input);
      this.releasing.delete(input);
      this.litInputs = new Set([...this.litInputs, input]);
      this.notify();
    } else {
      if (this.pressed.has(input)) {
        this.releasing.add(input);
      } else {
        this.setDeviceInput(input, false);
      }
      this.fading.set(
        input,
        setTimeout(() => {
          this.litInputs = new Set([...this.litInputs].filter((lit) => lit !== input));
          this.notify();
        }, kLitAfterReleaseMs)
      );
    }
  };

  /** Starts or stops the time of the micro:bit. */
  setRunning(running: boolean): void {
    if (running) {
      this.simulator.start();
    } else {
      this.simulator.stop();
    }
  }

  /** Subscribes to every change of what the other methods return. Returns an unsubscribe function. */
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Brightness of the 25 LEDs, 0 to 255, row by row from the top left. The same array until one changes. */
  getLeds = (): readonly number[] => this.leds;

  /** Whether the input `rule` reads is down, or came up less than a second ago. */
  isLit(rule: BenchRule): boolean {
    return rule.input !== undefined && this.litInputs.has(rule.input);
  }

  /** The rule whose picture is on the display, or undefined while it shows no rule's picture. */
  getShownRule = (): BenchRule | undefined => this.shownRule;

  /** Stops the micro:bit for good. */
  dispose(): void {
    this.simulator.stop();
    this.device.runtime.unload();
    for (const timer of this.fading.values()) {
      clearTimeout(timer);
    }
    this.listeners.clear();
  }

  private setDeviceInput(input: BoardInput, down: boolean): void {
    const { microbit } = this.device;
    if (input === "logo") {
      microbit.setLogoTouched(down);
    } else {
      microbit.setButtonPressed(input, down);
    }
  }

  private takeFrame(): void {
    this.pressed.clear();
    for (const input of this.releasing) {
      this.setDeviceInput(input, false);
    }
    this.releasing.clear();
    const { pixels } = this.device.snapshot().display;
    if (pixels.some((brightness, i) => brightness !== this.leds[i])) {
      this.leds = [...pixels];
      this.shownRule = this.program.rules.find((_, i) =>
        this.pictures[i]?.every((brightness, led) => brightness === pixels[led])
      );
      this.notify();
    }
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }
}
