import type { CSSProperties, ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { kBoardViewBox, kCapCenters, kLogoLight } from "./board-geometry";
import type { BoardButton, BoardInput, BoardInputListener } from "./board-holds";
import { BoardHolds, holdHandlers } from "./board-holds";

/**
 * Where each button takes a press, as shares of the board. A hit area is at
 * least 44 by 44 CSS pixels on a board 139 pixels wide or more. B grows upward
 * and A+B downward from the line between them, so they never overlap.
 */
const kHitAreas: Readonly<Record<BoardButton, CSSProperties>> = {
  A: { left: "2%", bottom: "39%", width: "17.5%", height: "22%" },
  B: { right: "1.8%", bottom: "39%", width: "17.5%", height: "22%" },
  "A+B": { right: "1.8%", top: "61%", width: "17.5%", height: "15.8%" },
  logo: { left: "50%", top: "6%", width: "24%", height: "18%", transform: "translateX(-50%)" },
};

/** The smallest hit area, held to a share of the board so that neighbors on a tiny board stay apart. */
const kMinHitArea: CSSProperties = { minWidth: "min(44px, 32%)", minHeight: "min(44px, 39%)" };

/**
 * The buttons laid over a board drawing: A, B, the logo and A+B, each with the
 * frame it shows under the pointer or keyboard focus. `down` is what the board
 * draws as down. A press still held at unmount is released.
 */
export function BoardButtons({
  down,
  onInputChange,
}: {
  down: Readonly<Record<BoardInput, boolean>>;
  onInputChange: BoardInputListener;
}) {
  const listener = useRef(onInputChange);
  useEffect(() => {
    listener.current = onInputChange;
  });
  const [holds] = useState(() => new BoardHolds((input, inputDown) => listener.current(input, inputDown)));
  useEffect(() => () => holds.releaseAll(), [holds]);

  const button = (id: BoardButton, name: string, pressed: boolean) => (
    <button
      type="button"
      aria-label={name}
      aria-pressed={pressed}
      data-board-button={id}
      className="peer absolute cursor-pointer touch-none rounded-xl bg-transparent p-0 outline-hidden [-webkit-touch-callout:none]"
      style={{ ...kHitAreas[id], ...kMinHitArea }}
      {...holdHandlers(holds, id)}
    />
  );

  return (
    <>
      <div className="contents">
        {button("A", "Button A", down.A)}
        <CapFrame {...kCapCenters.A} />
      </div>
      <div className="contents">
        {button("logo", "Touch logo", down.logo)}
        {!down.logo && (
          <Overlay className="opacity-0 peer-hover:opacity-35 peer-focus-visible:opacity-35">
            <rect {...kLogoLight} />
          </Overlay>
        )}
        <Overlay className="opacity-0 peer-focus-visible:opacity-85">
          <rect x={198} y={31.5} width={104.5} height={65} rx={32.5} fill="none" stroke="#ffffff" strokeWidth={4} />
        </Overlay>
      </div>
      <div className="contents">
        {button("B", "Button B", down.B)}
        <CapFrame {...kCapCenters.B} />
      </div>
      <div className="contents">
        {button("A+B", "Buttons A and B together", down.A && down.B)}
        <CapFrame {...kCapCenters["A+B"]} />
      </div>
    </>
  );
}

/** The frame around the button centered at `cx`, `cy`, shown while the button before it is hovered or focused. */
function CapFrame({ cx, cy }: { cx: number; cy: number }) {
  return (
    <Overlay className="opacity-0 peer-hover:opacity-85 peer-focus-visible:opacity-85">
      <rect x={cx - 31} y={cy - 31} width={62} height={62} rx={8} fill="none" stroke="#ffffff" strokeWidth={4} />
    </Overlay>
  );
}

/** An SVG in board units over the whole board, which lets presses through. */
function Overlay({ className, children }: { className: string; children: ReactNode }) {
  return (
    <svg
      viewBox={kBoardViewBox}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 size-full overflow-visible ${className}`}
    >
      {children}
    </svg>
  );
}
