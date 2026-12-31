import { type BoardHolds, holdHandlers } from "./board-holds";

interface BoardKeyProps {
  /** The button of the micro:bit it stands for, whose letter is raised on its cap. */
  letter: "A" | "B";
  /** Whether to draw it as down. */
  isDown: boolean;
  /** What a press on it holds the button in. */
  holds: BoardHolds;
}

/** One button of a micro:bit by itself, for beside a board too small to press. It is as wide as its container, and square. */
export function BoardKey({ letter, isDown, holds }: BoardKeyProps) {
  const letterY = isDown ? 41 : 38.6;
  return (
    <button
      type="button"
      aria-label={`Button ${letter}`}
      aria-pressed={isDown}
      data-board-button={letter}
      className="block aspect-square w-full cursor-pointer touch-none select-none rounded-lg outline-offset-2 outline-white [-webkit-touch-callout:none] focus-visible:outline-3"
      {...holdHandlers(holds, letter)}
    >
      <svg viewBox="0 0 64 64" aria-hidden="true" className="block size-full">
        <rect x={1} y={1} width={62} height={62} rx={5} fill="#979797" />
        {[10, 54].flatMap((cy) =>
          [10, 54].map((cx) => <circle key={`${cx},${cy}`} cx={cx} cy={cy} r={5.4} fill="#545454" />)
        )}
        <circle cx={32} cy={32} r={23.5} fill="#050505" />
        <circle cx={32} cy={isDown ? 33 : 30.6} r={isDown ? 18.6 : 20.6} fill={isDown ? "#161616" : "#303030"} />
        {!isDown && (
          <path
            d="M18.5 21.5a17.5 17.5 0 0 1 27 0"
            fill="none"
            stroke="#8b8b8b"
            strokeWidth={2}
            strokeLinecap="round"
            strokeOpacity={0.9}
          />
        )}
        <g className="font-sans" fontSize={22} fontWeight={700} textAnchor="middle">
          <text x={32.9} y={letterY + 1.1} fill="#000000">
            {letter}
          </text>
          <text x={31.4} y={letterY - 0.8} fill="#ffffff" fillOpacity={0.85}>
            {letter}
          </text>
          <text x={32} y={letterY} fill="#a9a9a9">
            {letter}
          </text>
        </g>
      </svg>
    </button>
  );
}
