/**
 * Fill color of an LED of the given brightness, on the micro:bit display's own
 * red palette. An unlit LED reads as a dark red recess; a lit one takes the
 * display red at an alpha rising with brightness.
 *
 * @param brightness - LED brightness, 0 (unlit) to 255 (full).
 */
export function ledColor(brightness: number): string {
  if (brightness <= 0) {
    return "rgba(120, 20, 20, 0.35)";
  }
  const intensity = 0.3 + (0.7 * brightness) / 255;
  return `rgba(239, 68, 68, ${intensity.toFixed(3)})`;
}

/** Blur radius, in CSS pixels, of the halo a full-brightness display LED casts. */
const kDeviceGlowBlur = 4;

/** Spread radius, in CSS pixels, every lit display LED's halo is drawn at. */
const kDeviceGlowSpread = 1.5;

/** Alpha the halo of a full-brightness display LED is drawn at. */
const kDeviceGlowAlpha = 0.3;

/**
 * The `box-shadow` an LED of the given brightness casts on the simulated
 * device's display: a halo in the display red at a fixed
 * {@link kDeviceGlowSpread}px spread, its blur and alpha scaled by the
 * brightness. An unlit LED casts none and yields `undefined`.
 *
 * @param brightness - LED brightness, 0 (unlit) to 255 (full).
 */
export function deviceLedGlow(brightness: number): string | undefined {
  if (brightness <= 0) {
    return undefined;
  }
  const scale = brightness / 255;
  const blur = (kDeviceGlowBlur * scale).toFixed(2);
  const alpha = (kDeviceGlowAlpha * scale).toFixed(3);
  return `0 0 ${blur}px ${kDeviceGlowSpread}px rgba(239, 68, 68, ${alpha})`;
}

/** Fill color of an unlit LED on the board drawing. */
const kBoardLedOff = "#2b2b2b";

/** Red, green and blue of the faintest lit LED on the board drawing. */
const kBoardLedFaint = [120, 30, 24];

/** Red, green and blue of a full-brightness LED on the board drawing. */
const kBoardLedFull = [255, 205, 192];

/**
 * Fill color of an LED on the board drawing: a dark gray when unlit, and from a
 * deep red to a pale, almost white red as the brightness rises.
 *
 * @param brightness - LED brightness, 0 (unlit) to 255 (full).
 */
export function boardLedColor(brightness: number): string {
  if (brightness <= 0) {
    return kBoardLedOff;
  }
  const channels = kBoardLedFaint.map((faint, i) =>
    Math.round(faint + ((kBoardLedFull[i] - faint) * brightness) / 255)
  );
  return `rgb(${channels.join(",")})`;
}

/**
 * Opacity of the red glow around an LED on the board drawing, 0 to 1. An unlit
 * LED has none.
 *
 * @param brightness - LED brightness, 0 (unlit) to 255 (full).
 */
export function boardLedGlowOpacity(brightness: number): number {
  return brightness <= 0 ? 0 : 0.3 + (0.7 * brightness) / 255;
}

/** Radial gradient stops, center to rim, of the glow around a lit LED on the board drawing. */
export const kBoardLedGlowStops: readonly { offset: number; color: string; opacity: number }[] = [
  { offset: 0, color: "#ff4a36", opacity: 0.95 },
  { offset: 0.45, color: "#ff3a28", opacity: 0.5 },
  { offset: 1, color: "#ff2a18", opacity: 0 },
];
