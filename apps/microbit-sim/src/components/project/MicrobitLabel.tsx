import type { MicrobitLabelParts } from "@/services/project-microbits";

/** The label of a micro:bit in one line. Where it is too long the name is cut short, and never the number. */
export function MicrobitLabel({ name, number }: MicrobitLabelParts) {
  return (
    <span className="flex min-w-0">
      <span className="truncate">{name}</span>
      {number !== undefined && <span className="shrink-0 whitespace-pre"> {number}</span>}
    </span>
  );
}
