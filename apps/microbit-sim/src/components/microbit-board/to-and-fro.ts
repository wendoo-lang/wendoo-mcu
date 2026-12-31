/** How long a turn counts toward a shake, in milliseconds. */
const kTurnMs = 700;

/** Turns that make a shake. */
const kShakeTurns = 3;

/** Where a movement stood when it last went a stroke further, and which way it went; 0 before the first stroke. */
interface Axis {
  at: number;
  direction: number;
  /** When it turned, in milliseconds, latest last. */
  turns: readonly number[];
}

/**
 * Recognizes a movement quickly to and fro, sideways or up and down, from the
 * places it passes. A turn counts once the movement has gone a `stroke` back.
 */
export class ToAndFro {
  private readonly stroke: number;
  private axes: Readonly<Record<"x" | "y", Axis>>;

  /** Starts at the place `x`, `y`. Places and `stroke` are in the same unit. */
  constructor(x: number, y: number, stroke: number) {
    this.stroke = stroke;
    this.axes = { x: { at: x, direction: 0, turns: [] }, y: { at: y, direction: 0, turns: [] } };
  }

  /** Takes the next place, reached at `time` in milliseconds. Returns whether the movement turned there. */
  move(x: number, y: number, time: number): boolean {
    const turnedX = this.follow(this.axes.x, x, time);
    const turnedY = this.follow(this.axes.y, y, time);
    return turnedX || turnedY;
  }

  /** Whether the turns up to `time` make a shake. */
  isShake(time: number): boolean {
    return [this.axes.x, this.axes.y].some(
      ({ turns }) => turns.filter((turn) => time - turn < kTurnMs).length >= kShakeTurns
    );
  }

  /** Forgets every turn so far. */
  forgetTurns(): void {
    this.axes.x.turns = [];
    this.axes.y.turns = [];
  }

  private follow(axis: Axis, at: number, time: number): boolean {
    const step = at - axis.at;
    if (Math.abs(step) < this.stroke) {
      return false;
    }
    const direction = Math.sign(step);
    const turned = axis.direction !== 0 && direction !== axis.direction;
    axis.at = at;
    axis.direction = direction;
    if (turned) {
      axis.turns = [...axis.turns, time].slice(-kShakeTurns);
    }
    return turned;
  }
}
