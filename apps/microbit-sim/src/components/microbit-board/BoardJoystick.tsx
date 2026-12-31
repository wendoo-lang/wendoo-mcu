import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@wendoo/ui/ui/dropdown-menu";
import { AccelerometerGesture } from "@wendoo/wodal/targets/microbit-v2";
import { Check } from "lucide-react";
import { useState } from "react";
import { kMenuClasses, kMenuItemClasses } from "../menu-classes";
import { kBoardHeight, kBoardWidth, kMinHitArea } from "./board-geometry";
import { type BoardGesture, boardGestureOf, kBoardGestures } from "./board-gestures";
import type { BoardHand, HeldBoard } from "./board-hand";
import { kLevel, kMaxTilt } from "./board-tilt";
import { Overlay } from "./Overlay";

/** Center of the joystick's dish, in board units. */
const kCenter = { cx: 438, cy: 62 };

/** How far the knob goes from the middle of its dish, in board units. */
const kKnobReach = 22;

interface BoardJoystickProps {
  hand: BoardHand;
  /** How the hand holds the board, or undefined while it does not. */
  held: HeldBoard | undefined;
  /** The posture chosen in the list, or what of it plays. */
  chosen: AccelerometerGesture;
  onChoose: (gesture: BoardGesture) => void;
}

/**
 * The joystick at the top right of the board. Its knob leans as the board is
 * held or as the chosen posture has it. An arrow key tilts while it is held;
 * Enter, Space or a press that does not drag opens the list of postures. Lay it
 * over a board drawing whose element gives the presses on `data-board-joystick`
 * to `hand`.
 */
export function BoardJoystick({ hand, held, chosen, onChoose }: BoardJoystickProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [rattles, setRattles] = useState(false);
  const { right, up } = held?.tilt ?? boardGestureOf(chosen)?.tilt ?? kLevel;
  const isFaceDown = !held && chosen === AccelerometerGesture.FaceDown;
  const { cx, cy } = kCenter;
  return (
    <>
      <Overlay>
        <g fill="none" stroke="#e6ecec" strokeOpacity={0.85}>
          <circle cx={cx} cy={cy} r={36} fill="#000000" strokeWidth={1.8} />
          <circle cx={cx} cy={cy} r={15} strokeWidth={1.2} strokeOpacity={0.5} />
          <path d={`M${cx} ${cy - 33}v8M${cx} ${cy + 25}v8M${cx - 33} ${cy}h8M${cx + 25} ${cy}h8`} strokeWidth={1.6} />
        </g>
        <g
          className={held ? "" : "transition-transform duration-300 ease-[cubic-bezier(.2,1.5,.4,1)]"}
          style={{ transform: `translate(${(right / kMaxTilt) * kKnobReach}px, ${(-up / kMaxTilt) * kKnobReach}px)` }}
        >
          <g className={rattles ? "animate-board-rattle" : ""} onAnimationEnd={() => setRattles(false)}>
            <circle cx={cx} cy={cy} r={12} fill={isFaceDown ? "#000000" : "#d9e1e4"} stroke="#d9e1e4" strokeWidth={2} />
            {!isFaceDown && <circle cx={cx - 4} cy={cy - 4.5} r={3.6} fill="#ffffff" />}
          </g>
        </g>
      </Overlay>
      <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            data-board-joystick=""
            aria-label="Tilt"
            title="Drag to tilt or shake, press for more"
            className="absolute -translate-1/2 cursor-move touch-none rounded-full bg-transparent p-0 outline-hidden [-webkit-touch-callout:none] focus-visible:ring-3 focus-visible:ring-white"
            style={{
              left: `${(cx / kBoardWidth) * 100}%`,
              top: `${(cy / kBoardHeight) * 100}%`,
              width: "16%",
              aspectRatio: 1,
              ...kMinHitArea,
            }}
            // The menu would open as the pointer goes down, and by the arrow keys.
            onPointerDown={(event) => {
              event.preventDefault();
              event.currentTarget.focus({ preventScroll: true });
            }}
            onClick={(event) => {
              if (event.detail === 0 || !hand.hasDragged) {
                setIsOpen(true);
              }
            }}
            onKeyDown={(event) => {
              const isShortcut = event.metaKey || event.ctrlKey || event.altKey;
              if (!isShortcut && hand.pressKey(event.key)) {
                event.preventDefault();
              }
            }}
            onKeyUp={(event) => hand.releaseKey(event.key)}
            onBlur={() => hand.releaseKeys()}
            onContextMenu={(event) => event.preventDefault()}
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" collisionPadding={8} className={`${kMenuClasses} w-42`}>
          {kBoardGestures.map((entry) => {
            const isChosen = entry.gesture === chosen;
            return (
              <DropdownMenuItem
                key={entry.gesture}
                {...(entry.playsOnce ? {} : { role: "menuitemradio", "aria-checked": isChosen })}
                data-board-gesture={entry.gesture}
                className={`${kMenuItemClasses} min-h-9.5 ${isChosen ? "bg-accent" : ""}`}
                onClick={() => {
                  setRattles(entry.gesture === AccelerometerGesture.Shake);
                  onChoose(entry);
                }}
              >
                <span className="flex-1">{entry.name}</span>
                {isChosen && <Check aria-hidden="true" />}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
