import { readProjectDocument } from "@wendoo/app-host";
import type { BoardColor } from "@/components/microbit-board/board-colors";
import { name as appName } from "../../package.json";
import coinTossDocument from "../../projects/coin-toss.wendoo?raw";
import heartbeatDocument from "../../projects/heartbeat.wendoo?raw";
import nightLightDocument from "../../projects/night-light.wendoo?raw";
import radioDoorbellDocument from "../../projects/radio-doorbell.wendoo?raw";
import type { CardGround } from "./card-boards";

/** A project the app ships as an example. Its document holds its name and the description its card shows. */
export interface ShippedExample {
  /** Names the example. Never change it. */
  readonly id: string;
  /** Text of its `.wendoo` document. */
  readonly document: string;
  /**
   * What its card shows on each of its micro:bits, in the order of the fleet:
   * the brightness of the 25 LEDs, 0 (unlit) to 255 (full), row by row from the
   * top left.
   */
  readonly boards: readonly (readonly number[])[];
  /** The color they stand on. */
  readonly ground: CardGround;
  /** The color of the first of them. */
  readonly firstColor: BoardColor;
}

/** The brightness values of a display drawn as text, a word for each row: `#` is a lit LED, `.` an unlit one. */
function frame(art: string): readonly number[] {
  return art.split(" ").flatMap((row) => [...row].map((led) => (led === "#" ? 255 : 0)));
}

/** The examples the app ships, in the order the home screen shows them. */
export const shippedExamples: readonly ShippedExample[] = [
  {
    id: "heartbeat",
    document: heartbeatDocument,
    boards: [frame(".#.#. ##### ##### .###. ..#..")],
    ground: "rose",
    firstColor: "blue",
  },
  {
    id: "coin-toss",
    document: coinTossDocument,
    boards: [frame("..... .#.#. ..... #...# .###.")],
    ground: "indigo",
    firstColor: "yellow",
  },
  {
    id: "radio-doorbell",
    document: radioDoorbellDocument,
    boards: [frame("..... ..... ..... ..... ....."), frame("..#.. .###. .###. ##### ..#..")],
    ground: "teal",
    firstColor: "red",
  },
  {
    id: "night-light",
    document: nightLightDocument,
    boards: [frame("##### ##### ##### ##### #####")],
    ground: "violet",
    firstColor: "green",
  },
];

/** The name and the description of an example, as its document gives them. Throws when the document is invalid. */
export function exampleWords({ id, document }: ShippedExample): { title: string; description: string } {
  const { content, diagnostics } = readProjectDocument(document, appName);
  if (!content) {
    throw new Error(`the example ${id} is invalid: ${diagnostics[0]?.message}`);
  }
  return { title: content.name, description: content.description };
}
