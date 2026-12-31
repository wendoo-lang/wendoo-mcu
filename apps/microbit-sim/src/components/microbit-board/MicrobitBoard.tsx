import { AccelerometerGesture } from "@wendoo/wodal/targets/microbit-v2";
import { useState } from "react";
import { BoardButtons } from "./BoardButtons";
import { BoardJoystick } from "./BoardJoystick";
import { BoardLabel, useSaying } from "./BoardLabel";
import { BoardPicture } from "./BoardPicture";
import { LightScale, Thermometer, temperatureText } from "./BoardScale";
import type { BoardColor } from "./board-colors";
import { kBoardHeight, kBoardWidth } from "./board-geometry";
import { boardGestureOf } from "./board-gestures";
import type { BoardInput, BoardInputListener } from "./board-holds";
import { boardTurn, kLevel } from "./board-tilt";
import { type BoardMotion, useBoardHand } from "./use-board-hand";

/** What a sensor of the board reads, and who hears of each value the person sets. */
export interface BoardReading {
  readonly value: number;
  onChange(value: number): void;
}

/** Props of {@link MicrobitBoard}. */
export interface MicrobitBoardProps {
  /** Brightness of the 25 LEDs, 0 (unlit) to 255 (full), row by row from the top left. */
  leds: readonly number[];
  /** The inputs to draw as down, besides those a press on this drawing holds. */
  down?: Readonly<Partial<Record<BoardInput, boolean>>>;
  /** The color of the board. Blue when omitted. */
  color?: BoardColor;
  /** Whether to draw sound waves at both sides of the board. */
  soundPlaying?: boolean;
  /** Accessible name of the board. */
  label: string;
  /**
   * Whether what the micro:bit should run cannot run. The board then has little of
   * its color left, and its accessible name says so. What it shows and what can be
   * pressed on it stay as the other props say.
   */
  isStopped?: boolean;
  /**
   * Hears of each input that a press on the drawing puts down or lets up. With
   * it, the board has buttons to press: A, B, the logo and A+B. Without it, the
   * board is a picture that takes neither pointer nor focus.
   */
  onInputChange?: BoardInputListener;
  /** The light level, 0 to 255. With it, the board has the scale that sets it, and is as dark or bright as it says. */
  lightLevel?: BoardReading;
  /** The temperature in degrees Celsius, -10 to 50. With it, the board has the thermometer that sets it. */
  temperature?: BoardReading;
  /** With it, the board can be dragged to tilt and shake it, and has a joystick that does the same. */
  motion?: BoardMotion;
}

/** Little enough color to tell a stopped board from one that runs, and enough to tell it by its color. */
const kStoppedFilter = "saturate(.35) contrast(.78) brightness(1.08)";

/** The accessible name of the board `label` while it is stopped. */
export function stoppedBoardLabel(label: string): string {
  return `${label}, stopped`;
}

/**
 * Draws a micro:bit v2 across the width of its container, at the board's own
 * proportions. Sound waves reach past each side by 8% of the board's width.
 *
 * A press still held when the board unmounts, or when `onInputChange` is taken
 * away, is released through the last `onInputChange` given, and a tilt through
 * the last `motion`. Give the board a `key` per device, so that both are released
 * on the device they began on.
 */
export function MicrobitBoard({
  leds,
  down,
  color = "blue",
  soundPlaying = false,
  label,
  isStopped = false,
  onInputChange,
  lightLevel,
  temperature,
  motion,
}: MicrobitBoardProps) {
  const [held, setHeld] = useState<Readonly<Partial<Record<BoardInput, boolean>>>>({});
  const [said, say] = useSaying();
  const {
    hand,
    held: heldBoard,
    dragHandlers,
  } = useBoardHand(motion, () => {
    motion?.onGesture(AccelerometerGesture.Shake);
    say({ text: boardGestureOf(AccelerometerGesture.Shake)!.name });
  });
  const isDown = {
    A: Boolean(down?.A || held.A),
    B: Boolean(down?.B || held.B),
    logo: Boolean(down?.logo || held.logo),
  };
  const hasControls = lightLevel !== undefined || temperature !== undefined || motion !== undefined;
  const interactive = onInputChange !== undefined || hasControls;
  const isDragged = heldBoard?.grip === "board";
  const sensed = heldBoard && motion && motion.sensed !== AccelerometerGesture.None && boardGestureOf(motion.sensed);

  return (
    <div
      {...{ role: interactive ? "group" : "img", "aria-label": isStopped ? stoppedBoardLabel(label) : label }}
      data-stopped={isStopped || undefined}
      className={[
        "relative w-full",
        interactive ? "select-none" : "pointer-events-none",
        motion && "cursor-grab active:cursor-grabbing",
        motion?.fingerTurnsBoard && "touch-none [-webkit-touch-callout:none]",
      ]
        .filter(Boolean)
        .join(" ")}
      style={{ aspectRatio: `${kBoardWidth} / ${kBoardHeight}` }}
      {...dragHandlers}
    >
      <div
        className={
          motion && !isDragged
            ? "size-full transition-transform duration-350 ease-[cubic-bezier(.2,1.3,.4,1)]"
            : "size-full"
        }
        style={{
          ...(motion && { transform: `perspective(1100px) ${boardTurn(isDragged ? heldBoard.tilt : kLevel)}` }),
          ...(isStopped && { filter: kStoppedFilter }),
        }}
      >
        <BoardPicture
          leds={leds}
          down={isDown}
          color={color}
          soundPlaying={soundPlaying}
          hasButtonAB={onInputChange !== undefined}
          lightLevel={lightLevel?.value}
        />
        {onInputChange && (
          <BoardButtons
            down={isDown}
            onInputChange={(input, inputDown) => {
              setHeld((current) => ({ ...current, [input]: inputDown }));
              onInputChange(input, inputDown);
            }}
          />
        )}
        {lightLevel && (
          <LightScale
            value={lightLevel.value}
            onChange={(value) => {
              lightLevel.onChange(value);
              say({ text: `light level ${value}`, isHeardAlready: true });
            }}
          />
        )}
        {temperature && (
          <Thermometer
            value={temperature.value}
            onChange={(value) => {
              temperature.onChange(value);
              say({ text: `temperature ${temperatureText(value)}`, isHeardAlready: true });
            }}
          />
        )}
        {motion && (
          <BoardJoystick
            hand={hand}
            held={heldBoard}
            chosen={motion.chosen}
            onChoose={({ gesture, name }) => {
              motion.onGesture(gesture);
              say({ text: name });
            }}
          />
        )}
      </div>
      {hasControls && <BoardLabel saying={said ?? (sensed ? { text: sensed.name } : undefined)} />}
    </div>
  );
}
