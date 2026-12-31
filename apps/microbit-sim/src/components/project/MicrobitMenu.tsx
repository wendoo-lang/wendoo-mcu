import { Popover, PopoverContent, PopoverTrigger } from "@wendoo/ui";
import { Ellipsis, Pencil, RotateCcw } from "lucide-react";
import { type ComponentProps, useId, useRef, useState } from "react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import type { BrainDeploy } from "@/services/brain-deploy";
import type { SimulatorInstance } from "@/services/simulator";
import { GesturePicker } from "../GesturePicker";
import { LightLevelSlider } from "../LightLevelSlider";
import { NameInputDialog } from "../NameInputDialog";
import { TemperatureSlider } from "../TemperatureSlider";
import { kMenuClasses, kMenuItemClasses } from "./menu-classes";
import { RoundIconButton } from "./RoundIconButton";

function PanelButton(props: Omit<ComponentProps<"button">, "type" | "className">) {
  return (
    <button
      {...props}
      type="button"
      className={`${kMenuItemClasses} flex w-full items-center text-left hover:bg-accent`}
    />
  );
}

interface MicrobitMenuProps {
  instance: SimulatorInstance;
  brainName: string;
  deploy: BrainDeploy;
}

/**
 * The "..." button of the view of one, and what it opens: the ways to rename the
 * brain, to reset the micro:bit and to export the brain, and the micro:bit's
 * inputs. It opens a panel of ordinary controls, in which a slider takes the arrow keys.
 */
export function MicrobitMenu({ instance, brainName, deploy }: MicrobitMenuProps) {
  const store = useMicrobitSimEnvironment();
  const { brainId } = instance;
  const [isOpen, setIsOpen] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const exportId = useId();
  const inputsId = useId();
  const closeThen = (act: () => void) => () => {
    setIsOpen(false);
    act();
  };
  const exports = [
    { format: ".hex", run: () => deploy.downloadHex(brainId) },
    { format: ".mcprogram", run: () => deploy.downloadProgram(brainId) },
    { format: ".brain", run: () => void deploy.downloadSource(brainId) },
  ];
  return (
    <>
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger asChild>
          <RoundIconButton
            ref={buttonRef}
            icon={Ellipsis}
            label="More for this micro:bit"
            data-testid="microbit-actions"
          />
        </PopoverTrigger>
        <PopoverContent
          align="end"
          collisionPadding={8}
          aria-label="More for this micro:bit"
          className={`${kMenuClasses} w-73`}
        >
          <PanelButton data-testid="brain-rename" onClick={closeThen(() => setIsRenaming(true))}>
            <Pencil aria-hidden="true" />
            Rename brain
          </PanelButton>
          <PanelButton data-testid="microbit-reset" onClick={closeThen(() => store.resetInstance(instance.id))}>
            <RotateCcw aria-hidden="true" />
            Reset
          </PanelButton>
          <div className="mx-0 my-1.5 h-px bg-border" />
          <fieldset aria-labelledby={exportId} className="px-3.5 pt-1 pb-2">
            <p id={exportId} className="text-sm font-medium text-muted-foreground">
              Export brain
            </p>
            <div className="mt-1.5 flex gap-1.5">
              {exports.map(({ format, run }) => (
                <button
                  key={format}
                  type="button"
                  data-testid={`brain-export-${format.slice(1)}`}
                  className="min-h-11 grow cursor-pointer rounded-lg border border-input px-2 text-sm font-medium hover:bg-accent"
                  onClick={closeThen(run)}
                >
                  {format}
                </button>
              ))}
            </div>
          </fieldset>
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
      {isRenaming && (
        <NameInputDialog
          title="Rename brain"
          submitLabel="Rename"
          initialValue={brainName}
          onSubmit={(name) => store.renameBrain(brainId, name)}
          onClose={() => setIsRenaming(false)}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            buttonRef.current?.focus();
          }}
        />
      )}
    </>
  );
}
