import type { AccelerometerGesture } from "@wendoo/wodal/targets/microbit-v2";
import type { PointerEvent } from "react";
import { useEffect, useRef, useState } from "react";
import { BoardHand, type HeldBoard } from "./board-hand";
import type { BoardTilt } from "./board-tilt";

/** What a board that can be tilted and shaken shows of its micro:bit, and what it tells it. */
export interface BoardMotion {
  /** What the accelerometer recognizes now, by its gesture code. */
  readonly sensed: number;
  /** The posture chosen in the list, or the shake or freefall that plays. */
  readonly chosen: AccelerometerGesture;
  /** Whether a finger on the board turns it too. The page then cannot be scrolled from there. */
  readonly fingerTurnsBoard?: boolean;
  /** Hears how a hand tilts the board, and undefined as it lets go. */
  onTilt(tilt: BoardTilt | undefined): void;
  /** Hears of a posture or a movement chosen in the list, and of a shake by hand. */
  onGesture(gesture: AccelerometerGesture): void;
}

/** The event handlers of the element around a board, which give `hand` the pointers that drag the board or its joystick. */
function dragHandlersOf(hand: BoardHand, { fingerTurnsBoard = false }: BoardMotion) {
  const release = (event: PointerEvent<HTMLDivElement>) => hand.release(event.pointerId);
  return {
    onPointerDown(event: PointerEvent<HTMLDivElement>) {
      const surface = event.currentTarget;
      const target = event.target as Element;
      // An open list lies elsewhere in the page, but its events come through here.
      if (event.button !== 0 || !surface.contains(target)) {
        return;
      }
      const joystick = target.closest("[data-board-joystick]");
      if (
        !joystick &&
        (target.closest("button, [role=slider]") || (event.pointerType === "touch" && !fingerTurnsBoard))
      ) {
        return;
      }
      (joystick ?? surface).setPointerCapture(event.pointerId);
      const { width } = surface.getBoundingClientRect();
      hand.press(joystick ? "joystick" : "board", event.pointerId, event.clientX, event.clientY, width);
    },
    onPointerMove(event: PointerEvent<HTMLDivElement>) {
      hand.move(event.pointerId, event.clientX, event.clientY, event.timeStamp);
    },
    onPointerUp: release,
    onPointerCancel: release,
  };
}

/** What {@link useBoardHand} gives a board drawing. */
interface UsedBoardHand {
  readonly hand: BoardHand;
  /** How the hand holds the board now, or undefined while it does not. */
  readonly held: HeldBoard | undefined;
  /** Event handlers for the element around the board and its joystick. Undefined for a board that cannot be tilted. */
  readonly dragHandlers: ReturnType<typeof dragHandlersOf> | undefined;
}

/**
 * The hand of one board drawing, and how it holds the board now. `onShake` hears
 * of each shake. A hold is let go through the last `motion` given as the board
 * unmounts, or as `motion` is taken away.
 */
export function useBoardHand(motion: BoardMotion | undefined, onShake: () => void): UsedBoardHand {
  const [held, setHeld] = useState<HeldBoard | undefined>();
  const listener = useRef({ motion, onShake });
  const hasMotion = motion !== undefined;
  const [hand] = useState(
    () =>
      new BoardHand({
        onMove: setHeld,
        onTilt: (tilt) => listener.current.motion?.onTilt(tilt),
        onShake: () => listener.current.onShake(),
      })
  );
  useEffect(() => {
    if (motion) {
      listener.current = { motion, onShake };
    }
  });
  useEffect(() => (hasMotion ? () => hand.letGo() : undefined), [hand, hasMotion]);
  return { hand, held, dragHandlers: motion && dragHandlersOf(hand, motion) };
}
