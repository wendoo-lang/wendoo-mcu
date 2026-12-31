import type { FocusEvent, KeyboardEvent, MouseEvent, PointerEvent } from "react";

/** A physical input of the micro:bit that a press on the board drawing can hold down. */
export type BoardInput = "A" | "B" | "logo";

/** Receives each change of an input: `down` is true as it goes down and false as it comes up. */
export type BoardInputListener = (input: BoardInput, down: boolean) => void;

/** A button on the board drawing. "A+B" holds the inputs A and B. */
export type BoardButton = BoardInput | "A+B";

/** What holds a button down: a pointer by its id, a key by its name, or {@link kClickSource}. */
type HoldSource = number | string;

/** The hold of a click that came with no pointer and no key. */
const kClickSource = "click";

/** How long such a click holds a button, in milliseconds. */
const kClickHoldMs = 150;

/** Every input, in the order their changes are reported. */
const kInputs: readonly BoardInput[] = ["A", "B", "logo"];

/** The inputs each button holds down. */
const kInputsOfButton: Readonly<Record<BoardButton, readonly BoardInput[]>> = {
  A: ["A"],
  B: ["B"],
  logo: ["logo"],
  "A+B": ["A", "B"],
};

/**
 * Tracks what is holding the buttons of one board. An input is down while at
 * least one pointer or key holds a button that includes it, and `onInputChange`
 * hears of an input only when that changes.
 */
export class BoardHolds {
  private readonly sources = new Map<BoardButton, Set<HoldSource>>();
  private readonly onInputChange: BoardInputListener;

  constructor(onInputChange: BoardInputListener) {
    this.onInputChange = onInputChange;
  }

  /** Adds `source` to what holds `button`. */
  press(button: BoardButton, source: HoldSource): void {
    this.change(() => {
      const holding = this.sources.get(button);
      if (holding) {
        holding.add(source);
      } else {
        this.sources.set(button, new Set([source]));
      }
    });
  }

  /** Removes `source` from what holds `button`. Does nothing if it was not holding it. */
  release(button: BoardButton, source: HoldSource): void {
    this.change(() => this.sources.get(button)?.delete(source));
  }

  /** Removes everything that holds `button`. */
  releaseButton(button: BoardButton): void {
    this.change(() => this.sources.delete(button));
  }

  /** Removes everything that holds any button. */
  releaseAll(): void {
    this.change(() => this.sources.clear());
  }

  private change(apply: () => void): void {
    const before = this.inputsDown();
    apply();
    const after = this.inputsDown();
    for (const input of kInputs) {
      if (before.has(input) !== after.has(input)) {
        this.onInputChange(input, after.has(input));
      }
    }
  }

  private inputsDown(): Set<BoardInput> {
    const down = new Set<BoardInput>();
    for (const [button, holding] of this.sources) {
      if (holding.size > 0) {
        for (const input of kInputsOfButton[button]) {
          down.add(input);
        }
      }
    }
    return down;
  }
}

/** The event handlers of a button element. Made by {@link holdHandlers}. */
export interface HoldHandlers {
  onPointerDown(event: PointerEvent<HTMLButtonElement>): void;
  onPointerUp(event: PointerEvent<HTMLButtonElement>): void;
  onPointerCancel(event: PointerEvent<HTMLButtonElement>): void;
  onPointerLeave(event: PointerEvent<HTMLButtonElement>): void;
  onKeyDown(event: KeyboardEvent<HTMLButtonElement>): void;
  onKeyUp(event: KeyboardEvent<HTMLButtonElement>): void;
  onClick(event: MouseEvent<HTMLButtonElement>): void;
  onBlur(event: FocusEvent<HTMLButtonElement>): void;
  onContextMenu(event: MouseEvent<HTMLButtonElement>): void;
}

/**
 * Returns the event handlers that make an element hold `button` in `holds`.
 *
 * A pointer holds with its main button from down until up, cancel or leaving
 * the element. Space and Enter hold while down, without scrolling the page.
 * A click with neither, as assistive technology sends, holds for a moment.
 * Losing focus releases every hold on the button. The context menu does not
 * open, since the pointer that opens one never reports its release.
 */
export function holdHandlers(holds: BoardHolds, button: BoardButton): HoldHandlers {
  const releasePointer = (event: PointerEvent<HTMLButtonElement>) => holds.release(button, event.pointerId);
  return {
    onPointerDown(event) {
      if (event.button !== 0) {
        return;
      }
      // A touch is captured by the element it starts on, and a captured pointer never leaves.
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
      holds.press(button, event.pointerId);
    },
    onPointerUp: releasePointer,
    onPointerCancel: releasePointer,
    onPointerLeave: releasePointer,
    onKeyDown(event) {
      if ((event.key !== " " && event.key !== "Enter") || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      event.preventDefault();
      if (!event.repeat) {
        holds.press(button, event.key);
      }
    },
    onKeyUp(event) {
      if (event.key === " ") {
        // Firefox clicks as Space comes up, whatever became of its key down.
        event.preventDefault();
      }
      holds.release(button, event.key);
    },
    onClick(event) {
      // The click of a pointer counts its presses, and those of the keys are prevented.
      if (event.detail === 0) {
        holds.press(button, kClickSource);
        setTimeout(() => holds.release(button, kClickSource), kClickHoldMs);
      }
    },
    onBlur() {
      holds.releaseButton(button);
    },
    onContextMenu(event) {
      event.preventDefault();
    },
  };
}
