import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";

interface RoundIconButtonProps extends Omit<ComponentProps<"button">, "type" | "className" | "children" | "title"> {
  icon: LucideIcon;
  /** Its accessible name, which is its tooltip as well. */
  label: string;
}

/** A button of the project screen that shows an icon alone, 44 px on a side. */
export function RoundIconButton({ icon: Icon, label, ...props }: RoundIconButtonProps) {
  return (
    <button
      {...props}
      type="button"
      aria-label={label}
      title={label}
      className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-foreground/10 aria-expanded:bg-foreground/10"
    >
      <Icon className="size-5" aria-hidden="true" />
    </button>
  );
}
