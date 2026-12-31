import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@wendoo/ui";
import { Ellipsis, RotateCcw } from "lucide-react";
import type { ReactNode } from "react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import type { SimulatorInstance } from "@/services/simulator";
import { kMenuClasses, kMenuItemClasses } from "../menu-classes";
import { RoundIconButton } from "./RoundIconButton";

interface MicrobitMenuProps {
  instance: SimulatorInstance;
  /** The accessible name of its button. */
  label: string;
  /** The entries after Reset. */
  children?: ReactNode;
}

/** The "..." button of a micro:bit, and its menu, which begins with Reset. */
export function MicrobitMenu({ instance, label, children }: MicrobitMenuProps) {
  const store = useMicrobitSimEnvironment();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <RoundIconButton icon={Ellipsis} label={label} data-testid="microbit-actions" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" collisionPadding={8} className={kMenuClasses}>
        <DropdownMenuItem
          data-testid="microbit-reset"
          className={kMenuItemClasses}
          onClick={() => store.resetInstance(instance.id)}
        >
          <RotateCcw aria-hidden="true" />
          Reset
        </DropdownMenuItem>
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
