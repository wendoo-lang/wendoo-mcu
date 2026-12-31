import type { PointerEvent, ReactNode } from "react";
import { kBoardHeight, kBoardWidth } from "./board-geometry";
import {
  kLightRange,
  kTemperatureRange,
  type ScaleRange,
  shareOfValue,
  temperatureColor,
  valueAtShare,
  valueOfKey,
} from "./board-scales";
import { Overlay } from "./Overlay";

/** The upper and lower end of every scale, in board units. */
const kTop = 142;
const kBottom = 284;
const kLength = kBottom - kTop;

/** Where a scale takes a press, in board units: around its middle, from its number to its foot. */
const kHitArea = { top: 108, width: 60, height: 203.5 };

/**
 * Where a finger takes hold of a scale: from its thumb, or beside it where button A
 * or B ends further in, toward the middle of the board. It is 44 px wide on a board
 * that has room for two of these and both buttons.
 */
const kTouchArea = {
  left: "pointer-coarse:left-[min(2%+44px,21.4%)]!",
  right: "pointer-coarse:right-[min(1.8%+44px,21%)] pointer-coarse:left-auto!",
} as const;

/** What stands on every scale, the light one and the thermometer. */
interface ScaleProps {
  value: number;
  /** Hears of each value the person sets, in the range of the scale. */
  onChange: (value: number) => void;
}

interface ReadingScaleProps extends ScaleProps {
  range: ScaleRange;
  /** Accessible name. */
  name: string;
  /** The value with its unit, as a screen reader says it. */
  valueText: string;
  /** What is printed above the scale. */
  printed: string;
  /** The side of the board it stands on. */
  side: "left" | "right";
  /** Middle of the scale across the board, in board units. */
  cx: number;
  color: string;
  /** Drawn under the scale, around its own middle. */
  foot: ReactNode;
  /** Middle of the foot down the board, in board units. */
  footY: number;
}

/** A vertical scale printed on the board, and the slider over it. Lay it over a board drawing. */
function ReadingScale(props: ReadingScaleProps) {
  const { value, onChange, range, name, valueText, printed, side, cx, color, foot, footY } = props;
  const level = shareOfValue(range, value) * kLength;
  const set = (next: number) => {
    if (next !== value) {
      onChange(next);
    }
  };
  const setFrom = (event: PointerEvent<HTMLDivElement>) => {
    const { top, height } = event.currentTarget.getBoundingClientRect();
    const y = kHitArea.top + ((event.clientY - top) / height) * kHitArea.height;
    set(valueAtShare(range, (kBottom - y) / kLength));
  };
  return (
    <>
      <Overlay>
        <text x={cx} y={130} textAnchor="middle" className="font-sans" fontSize={17} fontWeight={600} fill="#ffffff">
          {printed}
        </text>
        <rect
          x={cx - 6}
          y={kTop - 2}
          width={12}
          height={kLength + 4}
          rx={6}
          fill="#000000"
          stroke="#e6ecec"
          strokeOpacity={0.85}
          strokeWidth={1.8}
        />
        <rect x={cx - 4} y={kBottom - level} width={8} height={level} rx={4} fill={color} />
        <path
          d={[0, 0.25, 0.5, 0.75, 1].map((share) => `M${cx + 9} ${kTop + share * kLength}h5`).join("")}
          stroke="#e6ecec"
          strokeOpacity={0.85}
          strokeWidth={1.6}
        />
        <rect x={cx - 12} y={kBottom - level - 3} width={24} height={6} rx={3} fill="#ffffff" />
        <g transform={`translate(${cx} ${footY})`}>{foot}</g>
      </Overlay>
      <div
        role="slider"
        tabIndex={0}
        aria-label={name}
        aria-orientation="vertical"
        aria-valuemin={range.min}
        aria-valuemax={range.max}
        aria-valuenow={value}
        aria-valuetext={valueText}
        title={name}
        className={`absolute cursor-ns-resize touch-none rounded-xl outline-hidden focus-visible:ring-3 focus-visible:ring-white pointer-coarse:min-w-[min(44px,28.6%)] ${kTouchArea[side]}`}
        style={{
          left: `${((cx - kHitArea.width / 2) / kBoardWidth) * 100}%`,
          top: `${(kHitArea.top / kBoardHeight) * 100}%`,
          width: `${(kHitArea.width / kBoardWidth) * 100}%`,
          height: `${(kHitArea.height / kBoardHeight) * 100}%`,
        }}
        onPointerDown={(event) => {
          if (event.button === 0) {
            event.currentTarget.setPointerCapture(event.pointerId);
            setFrom(event);
          }
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            setFrom(event);
          }
        }}
        onKeyDown={(event) => {
          const next = event.metaKey || event.ctrlKey || event.altKey ? undefined : valueOfKey(range, value, event.key);
          if (next !== undefined) {
            event.preventDefault();
            set(next);
          }
        }}
      />
    </>
  );
}

/** The scale of the light level, left of the display, with a sun under it. */
export function LightScale(props: ScaleProps) {
  return (
    <ReadingScale
      {...props}
      range={kLightRange}
      name="Light level"
      valueText={String(props.value)}
      printed={String(props.value)}
      side="left"
      cx={119}
      color="#ffd95a"
      footY={302}
      foot={
        <>
          <circle r={4.6} fill="#ffd95a" />
          <path
            d="M0-10v2.6M0 7.4v2.6M-10 0h2.6M7.4 0h2.6M-7-7l1.8 1.8M5.2 5.2 7 7M-7 7l1.8-1.8M5.2-5.2 7-7"
            fill="none"
            stroke="#ffd95a"
            strokeWidth={2.2}
            strokeLinecap="round"
          />
        </>
      }
    />
  );
}

/** The thermometer, right of the display. */
export function Thermometer(props: ScaleProps) {
  const color = temperatureColor(props.value);
  return (
    <ReadingScale
      {...props}
      range={kTemperatureRange}
      name="Temperature"
      valueText={temperatureText(props.value)}
      printed={`${props.value}°`}
      side="right"
      cx={382}
      color={color}
      footY={298}
      foot={<circle r={11} fill={color} stroke="#e6ecec" strokeOpacity={0.85} strokeWidth={1.8} />}
    />
  );
}

/** A temperature with its unit. */
export function temperatureText(celsius: number): string {
  return `${celsius}°C`;
}
