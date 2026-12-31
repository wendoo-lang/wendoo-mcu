import { readProjectDocument } from "@wendoo/app-host";
import { ledsOfArt } from "@/components/microbit-board/led-art";
import { name as appName } from "../../package.json";
import coinTossDocument from "../../projects/coin-toss.wendoo?raw";
import heartbeatDocument from "../../projects/heartbeat.wendoo?raw";
import nightLightDocument from "../../projects/night-light.wendoo?raw";
import radioDoorbellDocument from "../../projects/radio-doorbell.wendoo?raw";
import type { CardBoard, CardGround } from "./card-boards";

/** A project the app ships as an example. Its document holds its name and the description its card shows. */
export interface ShippedExample {
  /** Names the example. Never change it. */
  readonly id: string;
  /** Text of its `.wendoo` document. */
  readonly document: string;
  /** What its card shows of each of its micro:bits, in the order of the project. */
  readonly boards: readonly CardBoard[];
  /** The color they stand on. */
  readonly ground: CardGround;
}

/** The examples the app ships, in the order the home screen shows them. */
export const shippedExamples: readonly ShippedExample[] = [
  {
    id: "heartbeat",
    document: heartbeatDocument,
    boards: [{ leds: ledsOfArt(".#.#. ##### ##### .###. ..#.."), color: "blue" }],
    ground: "rose",
  },
  {
    id: "coin-toss",
    document: coinTossDocument,
    boards: [{ leds: ledsOfArt("..... .#.#. ..... #...# .###."), color: "yellow" }],
    ground: "indigo",
  },
  {
    id: "radio-doorbell",
    document: radioDoorbellDocument,
    boards: [
      { leds: ledsOfArt("..... ..... ..... ..... ....."), color: "red" },
      { leds: ledsOfArt("..#.. .###. .###. ##### ..#.."), color: "blue" },
    ],
    ground: "teal",
  },
  {
    id: "night-light",
    document: nightLightDocument,
    boards: [{ leds: ledsOfArt("##### ##### ##### ##### #####"), color: "green" }],
    ground: "violet",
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
