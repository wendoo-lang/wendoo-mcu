import { AccelerometerGesture } from "@wendoo/wodal/targets/microbit-v2";
import { type BoardTilt, kMaxTilt } from "./board-tilt";

/** A posture the board can be put in, or a movement it can make, as the joystick's list offers it. */
export interface BoardGesture {
  readonly gesture: AccelerometerGesture;
  readonly name: string;
  /** Whether it is a movement that plays once, and not a posture that stays. */
  readonly playsOnce?: true;
  /** How far a posture leans the joystick. */
  readonly tilt?: BoardTilt;
}

/** Every {@link BoardGesture}, in the order of the list. The first is the board at rest. */
export const kBoardGestures: readonly BoardGesture[] = [
  { gesture: AccelerometerGesture.None, name: "level" },
  { gesture: AccelerometerGesture.Shake, name: "shake", playsOnce: true },
  { gesture: AccelerometerGesture.TiltLeft, name: "tilt left", tilt: { right: -kMaxTilt, up: 0 } },
  { gesture: AccelerometerGesture.TiltRight, name: "tilt right", tilt: { right: kMaxTilt, up: 0 } },
  { gesture: AccelerometerGesture.TiltUp, name: "tilt up", tilt: { right: 0, up: kMaxTilt } },
  { gesture: AccelerometerGesture.TiltDown, name: "tilt down", tilt: { right: 0, up: -kMaxTilt } },
  { gesture: AccelerometerGesture.FaceUp, name: "face up" },
  { gesture: AccelerometerGesture.FaceDown, name: "face down" },
  { gesture: AccelerometerGesture.Freefall, name: "freefall", playsOnce: true },
];

/** The entry of `gesture` in {@link kBoardGestures}, or undefined for one the list does not offer. */
export function boardGestureOf(gesture: number): BoardGesture | undefined {
  return kBoardGestures.find((entry) => entry.gesture === gesture);
}
