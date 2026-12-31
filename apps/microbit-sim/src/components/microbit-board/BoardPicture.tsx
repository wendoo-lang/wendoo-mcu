import { type CSSProperties, memo, useId } from "react";
import { boardLedColor, boardLedGlowOpacity, kBoardLedGlowStops } from "../../led-palette";
import { type BoardColor, kBoardPaints } from "./board-colors";
import { kBoardViewBox, kBoardWidth, kCapCenters, kColoredParts, kLogoLight } from "./board-geometry";
import type { BoardInput } from "./board-holds";
import { boardLightAt } from "./board-scales";

/** URL of the board's artwork: everything but the LEDs, the caps, the lit logo and the parts in the board's color. */
const kArtworkUrl = new URL("./board-artwork.svg", import.meta.url).href;

/** LEDs in a row of the display. */
const kLedColumns = 5;

interface BoardPictureProps {
  /** Brightness of the 25 LEDs, 0 (unlit) to 255 (full), row by row from the top left. */
  leds: readonly number[];
  /** Which inputs to draw as down. */
  down: Readonly<Record<BoardInput, boolean>>;
  color: BoardColor;
  /** Whether sound waves stand at both sides of the board. */
  soundPlaying: boolean;
  /** Whether the board has the button A+B, which the artwork lacks. */
  hasButtonAB: boolean;
  /** The light level, 0 to 255, that darkens and brightens the board but not its LEDs. Undefined draws the artwork as it is. */
  lightLevel: number | undefined;
}

/** The picture of a micro:bit v2, without anything to press. It fills a container of the board's own proportions. */
export function BoardPicture({ leds, down, color, soundPlaying, hasButtonAB, lightLevel }: BoardPictureProps) {
  const glowId = useId();
  const daylightId = useId();
  const { brightness, daylight } = boardLightAt(lightLevel);
  const dusk: CSSProperties | undefined = brightness < 1 ? { filter: `brightness(${brightness})` } : undefined;
  return (
    <>
      <img src={kArtworkUrl} alt="" draggable={false} className="block size-full" style={dusk} />
      <svg
        viewBox={kBoardViewBox}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 size-full overflow-visible"
      >
        <defs>
          <radialGradient id={glowId}>
            {kBoardLedGlowStops.map(({ offset, color, opacity }) => (
              <stop key={offset} offset={offset} stopColor={color} stopOpacity={opacity} />
            ))}
          </radialGradient>
          {daylight > 0 && (
            <linearGradient id={daylightId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#fff6d8" />
              <stop offset="1" stopColor="#fff6d8" stopOpacity={0} />
            </linearGradient>
          )}
        </defs>
        <path data-board-color={color} d={kColoredParts} fill={kBoardPaints[color]} fillRule="evenodd" style={dusk} />
        {daylight > 0 && (
          <rect width={kBoardWidth} height={374} rx={27} fill={`url(#${daylightId})`} fillOpacity={daylight} />
        )}
        {leds.map((brightness, i) => {
          const column = i % kLedColumns;
          const row = Math.trunc(i / kLedColumns);
          return <Led key={`r${row}c${column}`} row={row} column={column} brightness={brightness} glowId={glowId} />;
        })}
        {down.logo && <rect {...kLogoLight} strokeOpacity={0.85} />}
        <Cap {...kCapCenters.A} down={down.A} />
        <Cap {...kCapCenters.B} down={down.B} />
        {hasButtonAB && (
          <>
            <g style={dusk}>
              <Housing {...kCapCenters["A+B"]} />
            </g>
            <Cap {...kCapCenters["A+B"]} down={down.A && down.B} label="A+B" />
          </>
        )}
        {soundPlaying && (
          <path
            data-testid="board-sound"
            d="M512 176a44 44 0 0 1 0 54M530 156a74 74 0 0 1 0 94M-14 176a44 44 0 0 0 0 54M-32 156a74 74 0 0 0 0 94"
            fill="none"
            stroke="#ffffff"
            strokeWidth={7}
            strokeLinecap="round"
            strokeOpacity={0.9}
          />
        )}
      </svg>
    </>
  );
}

/** One LED of the display, with its glow while lit. `glowId` names the gradient the glow is filled with. */
const Led = memo(function Led({
  row,
  column,
  brightness,
  glowId,
}: {
  row: number;
  column: number;
  brightness: number;
  glowId: string;
}) {
  const cx = 159 + 46 * column;
  const cy = 124 + 44 * row;
  return (
    <>
      {brightness > 0 && (
        <ellipse
          cx={cx}
          cy={cy}
          rx={23}
          ry={29}
          fill={`url(#${glowId})`}
          fillOpacity={boardLedGlowOpacity(brightness)}
        />
      )}
      <rect
        data-testid="board-led"
        data-brightness={brightness}
        x={cx - 5.5}
        y={cy - 10.5}
        width={11}
        height={21}
        rx={2.5}
        fill={boardLedColor(brightness)}
      />
    </>
  );
});

/** The round cap of a button, sunk into its housing while down, with `label` printed on it. */
const Cap = memo(function Cap({ cx, cy, down, label }: { cx: number; cy: number; down: boolean; label?: string }) {
  return (
    <>
      <circle cx={cx} cy={cy} r={17} fill="#050505" />
      <circle cx={cx} cy={cy + (down ? 1 : -2)} r={down ? 12.5 : 14.5} fill={down ? "#141414" : "#303030"} />
      {!down && (
        <path
          d={`M${cx - 9} ${cy - 7.5}a11.5 11.5 0 0 1 18 0`}
          fill="none"
          stroke="#8b8b8b"
          strokeWidth={2.4}
          strokeLinecap="round"
          strokeOpacity={0.9}
        />
      )}
      {label && (
        <text
          x={cx}
          y={cy + (down ? 5 : 3)}
          textAnchor="middle"
          className="font-sans"
          fontSize={10.5}
          fontWeight={600}
          fill="#a8a8a8"
        >
          {label}
        </text>
      )}
    </>
  );
});

/** The square metal housing of a button, with a pin at each corner, for a button the artwork lacks. */
function Housing({ cx, cy }: { cx: number; cy: number }) {
  return (
    <>
      <rect x={cx - 28} y={cy - 28} width={56} height={56} rx={4} fill="#979797" />
      {[-18, 18].flatMap((dy) =>
        [-18, 18].map((dx) => <circle key={`${dx},${dy}`} cx={cx + dx} cy={cy + dy} r={6} fill="#545454" />)
      )}
    </>
  );
}
