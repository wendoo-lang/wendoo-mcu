/**
 * How far a board is turned out of level, in degrees: `right` with its right edge
 * going down, `up` with the edge with the logo coming up, both negative for the
 * other way. The two are the parts of one turn, whose size is their length.
 */
export interface BoardTilt {
  readonly right: number;
  readonly up: number;
}

/** The tilt of a board at rest. */
export const kLevel: BoardTilt = { right: 0, up: 0 };

/** The furthest a board turns, in degrees. */
export const kMaxTilt = 62;

/** The tilt of a held arrow key, in degrees: past where the micro:bit recognizes it. */
const kKeyTilt = 60;

/** The tilt each arrow key holds. */
const kTiltOfKey: Readonly<Record<string, BoardTilt>> = {
  ArrowLeft: { right: -kKeyTilt, up: 0 },
  ArrowRight: { right: kKeyTilt, up: 0 },
  ArrowUp: { right: 0, up: kKeyTilt },
  ArrowDown: { right: 0, up: -kKeyTilt },
};

/** The tilt the key named `key` holds, or undefined for a key that tilts nothing. */
export function tiltOfKey(key: string): BoardTilt | undefined {
  return kTiltOfKey[key];
}

/** `tilt` in the same direction, no further than {@link kMaxTilt}. */
export function limitedTilt({ right, up }: BoardTilt): BoardTilt {
  const share = kMaxTilt / Math.max(kMaxTilt, Math.hypot(right, up));
  return { right: right * share, up: up * share };
}

/** The CSS `transform` that shows a board at `tilt`, as seen by someone who looks down on it. */
export function boardTurn({ right, up }: BoardTilt): string {
  const degrees = Math.hypot(right, up);
  return degrees === 0 ? "rotate3d(0, 1, 0, 0deg)" : `rotate3d(${-up}, ${right}, 0, ${degrees}deg)`;
}
