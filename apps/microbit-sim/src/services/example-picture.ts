import { boardLedColor } from "../led-palette";

/** Size of the picture, 4 wide to 3 high. */
const kWidth = 400;
const kHeight = 300;

/** Side of the square a board is drawn as, and the gap between two boards. */
const kBoardSize = 160;
const kBoardGap = 20;

/** Distance between the centers of neighboring LEDs. */
const kLedPitch = 26;

/**
 * URL of a picture of micro:bits standing side by side, at most two, each with
 * its display lit as in `boards`: 25 brightness values from 0 to 255, row by row
 * from the top left.
 */
export function boardsPictureUrl(boards: readonly (readonly number[])[]): string {
  const width = boards.length * kBoardSize + (boards.length - 1) * kBoardGap;
  const drawn = boards.map((leds, i) => {
    const x = (kWidth - width) / 2 + i * (kBoardSize + kBoardGap);
    return `<g transform="translate(${x} ${(kHeight - kBoardSize) / 2})">${boardMarkup(leds)}</g>`;
  });
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${kWidth} ${kHeight}">` +
    `<rect width="${kWidth}" height="${kHeight}" fill="#cfe3ea"/>${drawn.join("")}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function boardMarkup(leds: readonly number[]): string {
  const rects = leds.map((brightness, i) => {
    const x = kBoardSize / 2 + ((i % 5) - 2) * kLedPitch - 5;
    const y = kBoardSize / 2 + (Math.trunc(i / 5) - 2) * kLedPitch - 9;
    return `<rect x="${x}" y="${y}" width="10" height="18" rx="3" fill="${boardLedColor(brightness)}"/>`;
  });
  return `<rect width="${kBoardSize}" height="${kBoardSize}" rx="18" fill="#111111"/>${rects.join("")}`;
}
