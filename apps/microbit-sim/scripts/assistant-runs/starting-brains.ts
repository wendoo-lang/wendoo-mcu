import { fileURLToPath } from "node:url";
import type { AuthoringWorkspace, TargetFacts } from "@wendoo/assistant-bridge";
import { createAuthoringWorkspace } from "@wendoo/assistant-bridge";
import type { BrainShelf, TrialRequest, WrittenPage, WrittenRule } from "@wendoo/assistant-trials";
import { number, text, writePages } from "@wendoo/assistant-trials";
import { buildEmbeddedExtensionFromDir } from "@wendoo/bridge-app/node";
import { microBitV2TargetFacts } from "@wendoo/wodal/targets/microbit-v2/target-facts";
import { buildMicrobitLibraryShelf } from "@/services/microbit-extension-browser";
import {
  CODAL_LIB_COORDINATE,
  CORE_LIB_COORDINATE,
  MICROBIT_V2_LIB_COORDINATE,
  MICROBIT_V2_TARGET_COORDINATE,
  microbitDefaultExtensions,
} from "@/services/microbit-extension-coordinates";
import { tile } from "./tile-names";

const onePage = (...rules: readonly WrittenRule[]): readonly WrittenPage[] => [{ name: "Main", rules }];

/** The brains requests start from. `empty` is a brain as the app makes it. */
const writtenBrains = {
  empty: [],
  smiley: onePage({ when: [tile.buttonA, tile.pressed], do: [tile.drawImage, tile.happy] }),
  faces: onePage(
    { when: [tile.buttonA, tile.pressed], do: [tile.drawImage, tile.happy] },
    { when: [tile.buttonB, tile.pressed], do: [tile.drawImage, tile.sad] }
  ),
  beeper: onePage({
    when: [tile.buttonA, tile.pressed],
    do: [tile.beep, number(880), tile.duration, number(0.5, "time_seconds")],
  }),
  "night-light": onePage(
    { when: [tile.lightLevel, tile.lessThan, number(100)], do: [tile.drawImage, tile.heart] },
    { when: [tile.lightLevel, tile.atLeast, number(100)], do: [tile.clearDisplay] }
  ),
  chatty: onePage({ do: [tile.displayText, text("hi")] }),
  // While the text scrolls the display is busy, so the heart asked for then is dropped.
  "busy-screen": onePage(
    { when: [tile.buttonA, tile.pressed], do: [tile.displayText, text("hello there")] },
    { when: [tile.buttonB, tile.pressed], do: [tile.drawImage, tile.heart] }
  ),
  // Three rules race for one display, and those that lose are dropped.
  "split-animation": onePage(
    { do: [tile.drawImage, tile.heart] },
    { do: [tile.drawImage, tile.happy] },
    { do: [tile.drawImage, tile.sad] }
  ),
  alarm: [
    {
      name: "Waiting",
      rules: [
        { do: [tile.drawImage, tile.happy] },
        { when: [tile.gesture, tile.shake], do: [tile.goToPage, { page: "Alarm" }] },
      ],
    },
    {
      name: "Alarm",
      rules: [
        { when: [tile.pageStarts], do: [tile.radioSend, text("help")] },
        { do: [tile.beep, number(880)] },
        { do: [tile.drawImage, tile.sad] },
        { when: [tile.buttonA, tile.pressed], do: [tile.goToPage, { page: "Waiting" }] },
      ],
    },
  ],
} satisfies Record<string, readonly WrittenPage[]>;

/** Names a brain a request starts from. */
export type StartingBrainName = keyof typeof writtenBrains;

/** One request the assistant is tried on in microbit-sim. */
export type MicrobitRequest = TrialRequest<StartingBrainName>;

const directory = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

/** The target and the platform libraries under it, which every project of the app holds from its start. */
const platform = [
  buildEmbeddedExtensionFromDir(directory("../.."), MICROBIT_V2_TARGET_COORDINATE, "target"),
  buildEmbeddedExtensionFromDir(
    directory("../../../../packages/wodal/targets/microbit-v2/lib"),
    MICROBIT_V2_LIB_COORDINATE
  ),
  buildEmbeddedExtensionFromDir(directory("../../../../packages/wodal/lib"), CODAL_LIB_COORDINATE),
  buildEmbeddedExtensionFromDir(directory("../../../../external/wendoo-lang/packages/core/lib"), CORE_LIB_COORDINATE),
];

/** The name of every starting brain. In the app the person gives it, so it tells the assistant nothing. */
const brainName = "My Brain";

/** Opens micro:bit brains in Node, each in a workspace of its own as the page would hold it, in a new project. */
export class MicrobitShelf implements BrainShelf {
  readonly target: TargetFacts = microBitV2TargetFacts;

  /** A fresh workspace over the starting brain `name`, with nothing to undo. */
  open(name: StartingBrainName): AuthoringWorkspace {
    const draft = createAuthoringWorkspace(this.target, brainName);
    const pages = writtenBrains[name];
    if (pages.length > 0) writePages(draft, pages);
    return {
      ...createAuthoringWorkspace(this.target, brainName, { brainJson: draft.brainDef.toJson() }),
      libraryShelf: () => buildMicrobitLibraryShelf(microbitDefaultExtensions, platform),
    };
  }
}
