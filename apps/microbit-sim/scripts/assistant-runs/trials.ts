import type { Trials } from "@wendoo/assistant-trials";
import { requestSets } from "./requests";
import { MicrobitShelf } from "./starting-brains";

/** What microbit-sim tries its assistant on. */
export const microbitTrials: Trials = {
  shelf: new MicrobitShelf(),
  sets: requestSets,
  setsHelp: "first has one or more of each kind",
  firstTry: ["add-sound", "adjust-dark", "fix-screen-busy", "explain-alarm", "follow-up-beep-twice"],
  approved: { anthropic: 0, openai: 0, huggingface: 0 },
};
