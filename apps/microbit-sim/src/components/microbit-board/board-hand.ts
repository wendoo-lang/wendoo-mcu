import { type BoardTilt, kLevel, kMaxTilt, limitedTilt, tiltOfKey } from "./board-tilt";
import { ToAndFro } from "./to-and-fro";

/** What of the drawing a hand holds: the board itself, or its joystick. */
export type BoardGrip = "board" | "joystick";

/** How the hand holds the board now. */
export interface HeldBoard {
  readonly grip: BoardGrip;
  readonly tilt: BoardTilt;
}

/** Hears what a {@link BoardHand} does. */
export interface BoardHandListener {
  /** The hand took hold, moved, or, with undefined, let go. */
  onMove(held: HeldBoard | undefined): void;
  /** What the micro:bit has to sense from now on: a tilt, level during a shake, or undefined as the hand lets go. */
  onTilt(tilt: BoardTilt | undefined): void;
  /** The hand shook the board. Once for each shake, however long it goes on. */
  onShake(): void;
}

/** How a drag of each grip counts, as shares of the board's width. */
const kDrags: Readonly<Record<BoardGrip, { full: number; stroke: number }>> = {
  // `full` tilts all the way, and `stroke` is the least that counts toward a shake.
  board: { full: kMaxTilt / 130, stroke: 0.06 },
  joystick: { full: 0.044, stroke: 0.0352 },
};

/** How far a pointer goes before it drags, in CSS pixels. */
const kSlack = 4;

/** How long after its last turn a shake is over, in milliseconds. */
const kCalmMs = 500;

/** A pointer that is down on the board. */
interface Drag {
  readonly pointerId: number;
  readonly grip: BoardGrip;
  readonly x: number;
  readonly y: number;
  readonly boardWidth: number;
  /** Undefined until the pointer has gone further than {@link kSlack}. */
  swing: ToAndFro | undefined;
  tilt: BoardTilt;
  /** Runs while the board is being shaken. */
  calming: ReturnType<typeof setTimeout> | undefined;
}

/**
 * The one hand that tilts and shakes a board drawing, by a pointer that drags
 * the board or its joystick, or by an arrow key held on the joystick. What takes
 * hold last holds alone. The board turns so that what is under a dragging
 * pointer goes with it, and the joystick leans to where it is dragged.
 */
export class BoardHand {
  private readonly listener: BoardHandListener;
  private drag: Drag | undefined;
  private key: string | undefined;
  private hasDragged_ = false;

  constructor(listener: BoardHandListener) {
    this.listener = listener;
  }

  /** Whether the pointer that went down last has moved far enough to drag, also once it is up again. */
  get hasDragged(): boolean {
    return this.hasDragged_;
  }

  /** A pointer went down at `x`, `y`, in CSS pixels, on a board drawn `boardWidth` wide. It tilts nothing until it moves. */
  press(grip: BoardGrip, pointerId: number, x: number, y: number, boardWidth: number): void {
    this.letGo();
    this.hasDragged_ = false;
    this.drag = { pointerId, grip, x, y, boardWidth, swing: undefined, tilt: kLevel, calming: undefined };
  }

  /** The pointer moved to `x`, `y` at `time` in milliseconds. */
  move(pointerId: number, x: number, y: number, time: number): void {
    const { drag } = this;
    if (drag?.pointerId !== pointerId) {
      return;
    }
    const { full, stroke } = kDrags[drag.grip];
    const dx = x - drag.x;
    const dy = y - drag.y;
    if (!drag.swing) {
      if (Math.hypot(dx, dy) < kSlack) {
        return;
      }
      this.hasDragged_ = true;
      drag.swing = new ToAndFro(drag.x, drag.y, stroke * drag.boardWidth);
    }
    const degreesPerPixel = kMaxTilt / (full * drag.boardWidth);
    // Dragged upward, the board's top edge goes down and away, and the joystick leans up.
    const upward = drag.grip === "board" ? dy : -dy;
    drag.tilt = limitedTilt({ right: dx * degreesPerPixel, up: upward * degreesPerPixel });
    this.listener.onMove({ grip: drag.grip, tilt: drag.tilt });
    const turned = drag.swing.move(x, y, time);
    if (drag.calming !== undefined) {
      if (turned) {
        this.waitForCalm(drag);
      }
    } else if (turned && drag.swing.isShake(time)) {
      this.waitForCalm(drag);
      this.listener.onTilt(kLevel);
      this.listener.onShake();
    } else {
      this.listener.onTilt(drag.tilt);
    }
  }

  /** The pointer came up or was taken away. */
  release(pointerId: number): void {
    if (this.drag?.pointerId === pointerId) {
      this.letGo();
    }
  }

  /** The key named `key` went down on the joystick. Returns whether it is one that tilts. */
  pressKey(key: string): boolean {
    const tilt = tiltOfKey(key);
    if (!tilt) {
      return false;
    }
    if (this.key !== key) {
      this.letGo();
      this.key = key;
      this.listener.onMove({ grip: "joystick", tilt });
      this.listener.onTilt(tilt);
    }
    return true;
  }

  /** The key named `key` came up. */
  releaseKey(key: string): void {
    if (this.key === key) {
      this.letGo();
    }
  }

  /** The joystick lost the keyboard: a key that holds it lets go. */
  releaseKeys(): void {
    if (this.key !== undefined) {
      this.letGo();
    }
  }

  /** Lets go of the board, whatever holds it. */
  letGo(): void {
    const isHeld = this.key !== undefined || this.drag?.swing !== undefined;
    clearTimeout(this.drag?.calming);
    this.drag = undefined;
    this.key = undefined;
    if (isHeld) {
      this.listener.onMove(undefined);
      this.listener.onTilt(undefined);
    }
  }

  private waitForCalm(drag: Drag): void {
    clearTimeout(drag.calming);
    drag.calming = setTimeout(() => {
      drag.calming = undefined;
      drag.swing?.forgetTurns();
      this.listener.onTilt(drag.tilt);
    }, kCalmMs);
  }
}
