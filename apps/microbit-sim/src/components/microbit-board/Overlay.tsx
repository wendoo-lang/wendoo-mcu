import type { ReactNode } from "react";
import { kBoardViewBox } from "./board-geometry";

/** An SVG in board units over the whole board, which lets presses through. */
export function Overlay({ className = "", children }: { className?: string; children: ReactNode }) {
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
