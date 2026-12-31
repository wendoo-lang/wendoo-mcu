/** The values a scale on the board can be set to, in whole numbers. */
export interface ScaleRange {
  readonly min: number;
  readonly max: number;
  /** How far an arrow key goes. */
  readonly step: number;
  /** How far Page Up and Page Down go. */
  readonly page: number;
}

/** The light level around the board, from dark to bright. */
export const kLightRange: ScaleRange = { min: 0, max: 255, step: 5, page: 26 };

/** The temperature of the board, in degrees Celsius. */
export const kTemperatureRange: ScaleRange = { min: -10, max: 50, step: 1, page: 5 };

/** Where `value` stands on the scale, from 0 at its lower end to 1 at its upper end. */
export function shareOfValue({ min, max }: ScaleRange, value: number): number {
  return (value - min) / (max - min);
}

/** The value at `share` of the scale's length from its lower end. Beyond an end, the value at that end. */
export function valueAtShare({ min, max }: ScaleRange, share: number): number {
  return Math.round(min + Math.max(0, Math.min(1, share)) * (max - min));
}

/** The value the key named `key` leads to from `value`, or undefined for a key that sets nothing. */
export function valueOfKey({ min, max, step, page }: ScaleRange, value: number, key: string): number | undefined {
  const within = (next: number) => Math.max(min, Math.min(max, next));
  switch (key) {
    case "ArrowUp":
    case "ArrowRight":
      return within(value + step);
    case "ArrowDown":
    case "ArrowLeft":
      return within(value - step);
    case "PageUp":
      return within(value + page);
    case "PageDown":
      return within(value - page);
    case "Home":
      return min;
    case "End":
      return max;
    default:
      return undefined;
  }
}

/** The light level at which the board is drawn as its artwork is. */
const kArtworkLight = 128;

/** How the light level shows on the board. */
export interface BoardLight {
  /** The `brightness()` of all but the display and the controls, 1 being that of the artwork. */
  readonly brightness: number;
  /** The opacity of the daylight that falls on the board, 0 being none. */
  readonly daylight: number;
}

/** How a board looks at `lightLevel`, 0 to 255, or without one, as its artwork is. */
export function boardLightAt(lightLevel: number = kArtworkLight): BoardLight {
  return {
    brightness: 1 - (Math.max(0, kArtworkLight - lightLevel) / kArtworkLight) * 0.6,
    daylight: (Math.max(0, lightLevel - kArtworkLight) / (kLightRange.max - kArtworkLight)) * 0.34,
  };
}

/** Red, green and blue of the thermometer when freezing, at 20 degrees, and at 40. */
const kColdToHot = [
  [86, 176, 255],
  [255, 176, 74],
  [255, 76, 58],
] as const;

/** The CSS color of the thermometer at `celsius`, from blue at 0 and below to red at 40 and above. */
export function temperatureColor(celsius: number): string {
  const place = Math.max(0, Math.min(2, celsius / 20));
  const from = Math.min(1, Math.trunc(place));
  const parts = kColdToHot[from].map((part, i) => Math.round(part + (kColdToHot[from + 1][i] - part) * (place - from)));
  return `rgb(${parts.join(", ")})`;
}
