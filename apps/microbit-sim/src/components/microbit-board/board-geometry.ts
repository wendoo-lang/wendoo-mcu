import type { CSSProperties } from "react";

/** Width of the board drawing, in its own units. */
export const kBoardWidth = 499;

/** Height of the board drawing, in its own units. */
export const kBoardHeight = 407;

/** The `viewBox` of every SVG laid over the board's artwork. */
export const kBoardViewBox = `0 0 ${kBoardWidth} ${kBoardHeight}`;

/** Path of what is painted in the board's color: its corner, and the A and B labels. Fill it with the even-odd rule. */
export const kColoredParts =
  "M115,56.7L173.1,0L115,0L115,56.7Z M114.2,0L25.9,0C12.1,2.1 0,13.3 0,27.7L0,111.6L114.2,0Z M173,27.9L202.5,0L173,0L173,27.9Z M54.1,242.4L54.1,274.1L22.4,274.1L54.1,242.4ZM48.1,270.9L51.7,270.9L46.5,256.6L43.4,256.6L38.3,270.9L41.8,270.9L42.4,269.2L47.5,269.2L48.1,270.9ZM45,260.7L46.7,266.6L43.2,266.6L45,260.7Z M446.2,164.6L446.2,132.8L477.9,132.8L446.2,164.6ZM449.1,135.8L449.1,150.2L455.1,150.2C459,150.2 459.8,147.7 459.8,146.2C459.8,144 458.1,142.9 457.2,142.9C458.3,142.6 459.7,141.5 459.7,139.7C459.7,138.2 458.9,135.8 455,135.8L449.1,135.8ZM452.4,144L454.5,144C456.1,144 456.5,145.1 456.5,145.8C456.5,146.6 456.1,147.6 454.5,147.6L452.4,147.6L452.4,144ZM454.4,141.7L452.4,141.7L452.4,138.3L454.4,138.3C456.1,138.3 456.4,139.4 456.4,140C456.4,140.7 456,141.7 454.4,141.7Z";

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

/** The smallest area in which a button takes a press, held to a share of the board so that neighbors on a tiny board stay apart. */
export const kMinHitArea: CSSProperties = { minWidth: "min(44px, 32%)", minHeight: "min(44px, 39%)" };
