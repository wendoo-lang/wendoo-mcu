import { Popover, PopoverContent, PopoverTrigger } from "@wendoo/ui";
import { Ellipsis, RotateCcw } from "lucide-react";
import { useId, useState } from "react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import type { SimulatorInstance } from "@/services/simulator";
import { GesturePicker } from "../GesturePicker";
import { LightLevelSlider } from "../LightLevelSlider";
import { TemperatureSlider } from "../TemperatureSlider";
import { kMenuClasses, kMenuItemClasses } from "./menu-classes";
import { RoundIconButton } from "./RoundIconButton";

interface MicrobitMenuProps {
  instance: SimulatorInstance;
}

/**
 * The "..." button of the view of one, and what it opens: Reset, and the micro:bit's
 * inputs, in a panel of ordinary controls, so that a slider takes the arrow keys.
 */
export function MicrobitMenu({ instance }: MicrobitMenuProps) {
  const store = useMicrobitSimEnvironment();
  const [isOpen, setIsOpen] = useState(false);
  const inputsId = useId();
  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <RoundIconButton icon={Ellipsis} label="More for this micro:bit" data-testid="microbit-actions" />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={8}
        aria-label="More for this micro:bit"
        className={`${kMenuClasses} w-73`}
      >
        <button
          type="button"
          data-testid="microbit-reset"
          className={`${kMenuItemClasses} flex w-full items-center text-left hover:bg-accent`}
          onClick={() => {
            setIsOpen(false);
            store.resetInstance(instance.id);
          }}
        >
          <RotateCcw aria-hidden="true" />
          Reset
        </button>
        <div className="mx-0 my-1.5 h-px bg-border" />
        <fieldset aria-labelledby={inputsId} className="flex flex-col gap-2.5 px-3.5 pt-1 pb-2.5">
          <p id={inputsId} className="text-sm font-medium text-muted-foreground">
            Inputs
          </p>
          <GesturePicker instance={instance} onSelected={() => setIsOpen(false)} />
          <LightLevelSlider instance={instance} />
          <TemperatureSlider instance={instance} />
        </fieldset>
      </PopoverContent>
    </Popover>
  );
}
