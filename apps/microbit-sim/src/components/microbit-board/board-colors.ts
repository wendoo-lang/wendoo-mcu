/** The colors a micro:bit v2 is made in. */
export type BoardColor = "blue" | "yellow" | "green" | "red";

/** Every {@link BoardColor}, in the order boards that stand together take them. */
export const kBoardColors: readonly BoardColor[] = ["blue", "yellow", "green", "red"];

/** The paint of each color, on the corner and the A and B labels of the board. */
export const kBoardPaints: Readonly<Record<BoardColor, string>> = {
  blue: "#3adcfe",
  yellow: "#ffd43a",
  green: "#3affb3",
  red: "#ff3a54",
};
