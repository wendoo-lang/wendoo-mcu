/** Width of the board drawing, in its own units. */
export const kBoardWidth = 499;

/** Height of the board drawing, in its own units. */
export const kBoardHeight = 407;

/** The `viewBox` of every SVG laid over the board's artwork. */
export const kBoardViewBox = `0 0 ${kBoardWidth} ${kBoardHeight}`;

/** Centers of the round button caps, in board units. */
export const kCapCenters = {
  A: { cx: 54, cy: 204.5 },
  B: { cx: 446.2, cy: 204.5 },
  "A+B": { cx: 446.2, cy: 275 },
} as const;

/** Attributes of the `<rect>` that lights the gold of the logo. Its `strokeOpacity` sets how much. */
export const kLogoLight = {
  x: 211,
  y: 44.5,
  width: 78.5,
  height: 39,
  rx: 19.5,
  fill: "none",
  stroke: "#fff6cf",
  strokeWidth: 10.6,
} as const;
