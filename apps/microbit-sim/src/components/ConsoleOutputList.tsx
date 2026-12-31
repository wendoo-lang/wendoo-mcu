import type { Ref } from "react";

/** One row of a console-output list: how severe it is, where it is, and the message text. */
export interface ConsoleOutputRow {
  readonly severity: "error" | "warning" | "info";
  /** Where it is, before the message: a `path:line:col`, or the name of a brain. */
  readonly location: string;
  /** The message text; wraps in full, never truncated. */
  readonly message: string;
}

const kSeverityClasses: Readonly<Record<ConsoleOutputRow["severity"], string>> = {
  error: "text-stopped",
  warning: "text-warning",
  info: "",
};

interface ConsoleOutputListProps {
  /** The rows to list, in order. */
  rows: readonly ConsoleOutputRow[];
  /** Accessible name of the list. */
  label: string;
  /** The list, which can take the keyboard to be scrolled. */
  ref?: Ref<HTMLUListElement>;
}

/** Console output: dense monospace rows, selectable for copying, that fill the height of what they stand in and scroll. */
export function ConsoleOutputList({ rows, label, ref }: ConsoleOutputListProps) {
  return (
    <ul
      ref={ref}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: a region that scrolls is reached by the keyboard
      tabIndex={0}
      aria-label={label}
      data-testid="console-output"
      className="size-full select-text overflow-y-auto px-4 pt-1 pb-3 font-mono text-[0.8125rem] leading-relaxed text-muted-foreground -outline-offset-2"
    >
      {rows.map(({ severity, location, message }, index) => (
        <li
          // Console rows carry no identity; the stable key is their position.
          // biome-ignore lint/suspicious/noArrayIndexKey: rows re-render as one unit
          key={index}
          data-testid="console-output-row"
          data-severity={severity}
          className="wrap-anywhere py-0.75"
        >
          <span className={kSeverityClasses[severity]}>{severity}</span>{" "}
          <span className="text-foreground">{location}:</span> {message}
        </li>
      ))}
    </ul>
  );
}
