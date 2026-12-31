import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@wendoo/ui";
import { Ellipsis, RotateCcw } from "lucide-react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import type { SimulatorInstance } from "@/services/simulator";
import { kMenuClasses, kMenuItemClasses } from "../menu-classes";
import { RoundIconButton } from "./RoundIconButton";

interface MicrobitMenuProps {
  instance: SimulatorInstance;
}

/** The "..." button of the view of one, and its menu, which holds Reset. */
export function MicrobitMenu({ instance }: MicrobitMenuProps) {
  const store = useMicrobitSimEnvironment();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <RoundIconButton icon={Ellipsis} label="More for this micro:bit" data-testid="microbit-actions" />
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
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
