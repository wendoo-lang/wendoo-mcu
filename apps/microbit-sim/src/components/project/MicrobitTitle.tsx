import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@wendoo/ui";
import { Check, ChevronDown, Plus, Trash2 } from "lucide-react";
import { type Ref, useEffect, useRef } from "react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import { microbitLabel } from "@/services/project-microbits";
import type { SimulatorInstance } from "@/services/simulator";
import { kMenuClasses, kMenuItemClasses, kMenuSeparatorClasses } from "../menu-classes";
import { type BoardColor, kBoardPaints } from "../microbit-board/board-colors";

/** The color of a micro:bit, before its label. */
function ColorMark({ color }: { color: BoardColor }) {
  return (
    <span aria-hidden="true" className="size-3.5 shrink-0 rounded-sm" style={{ background: kBoardPaints[color] }} />
  );
}

interface MicrobitListProps {
  microbits: readonly SimulatorInstance[];
  shown: SimulatorInstance;
  brainName: string;
}

/** The micro:bits of a brain at the top of the menu, the one shown marked. A menu opened by a key starts on it. */
function MicrobitList({ microbits, shown, brainName }: MicrobitListProps) {
  const store = useMicrobitSimEnvironment();
  const listRef = useRef<HTMLDivElement>(null);
  const shownRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The menu puts the keyboard on its first entry once it has been placed.
    const frame = requestAnimationFrame(() => {
      if (listRef.current?.contains(document.activeElement)) {
        shownRef.current?.focus();
      }
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset has no place in a menu
    <div ref={listRef} role="group" aria-label={`The micro:bits of ${brainName}`} className="max-h-77 overflow-y-auto">
      {microbits.map((microbit) => {
        const isShown = microbit === shown;
        return (
          <DropdownMenuItem
            key={microbit.id}
            ref={isShown ? shownRef : undefined}
            role="menuitemradio"
            aria-checked={isShown}
            data-testid="shown-microbit-option"
            onClick={() => store.showMicrobit(microbit.id)}
            className={`${kMenuItemClasses} ${isShown ? "bg-accent" : ""}`}
          >
            <ColorMark color={microbit.color} />
            <span className="min-w-0 flex-1 truncate">{microbitLabel(microbit, microbits, brainName)}</span>
            {isShown && <Check aria-hidden="true" />}
          </DropdownMenuItem>
        );
      })}
    </div>
  );
}

interface MicrobitTitleProps {
  instance: SimulatorInstance;
  /** Every micro:bit of the brain of `instance`, in order. */
  ofBrain: readonly SimulatorInstance[];
  brainName: string;
  ref?: Ref<HTMLButtonElement>;
}

/**
 * The heading of the view of one: the label of the micro:bit shown, as the
 * button of a menu that turns to another of its brain, adds one, or deletes it.
 */
export function MicrobitTitle({ instance, ofBrain, brainName, ref }: MicrobitTitleProps) {
  const store = useMicrobitSimEnvironment();
  const add = async () => {
    const id = await store.addMicrobit(instance.brainId);
    if (id !== undefined) {
      store.showMicrobit(id);
    }
  };
  return (
    <h2 className="-ml-3 min-w-0 flex-1">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            ref={ref}
            type="button"
            data-testid="shown-microbit"
            className="inline-flex min-h-11 max-w-full cursor-pointer items-center gap-1.5 rounded-xl bg-band-shade px-2.5 text-lg font-semibold @min-[1100px]/project:gap-2 @min-[1100px]/project:px-3 @min-[1100px]/project:text-[1.3125rem] text-band-foreground"
          >
            <ColorMark color={instance.color} />
            <span className="min-w-0 truncate">{microbitLabel(instance, ofBrain, brainName)}</span>
            <ChevronDown aria-hidden="true" className="size-4.25 shrink-0" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" sideOffset={6} collisionPadding={8} className={`${kMenuClasses} w-62.5`}>
          <MicrobitList microbits={ofBrain} shown={instance} brainName={brainName} />
          <DropdownMenuSeparator className={kMenuSeparatorClasses} />
          <DropdownMenuItem data-testid="add-microbit" className={kMenuItemClasses} onClick={() => void add()}>
            <Plus aria-hidden="true" />
            Add a micro:bit
          </DropdownMenuItem>
          <DropdownMenuItem
            data-testid="delete-microbit"
            disabled={ofBrain.length === 1}
            className={`${kMenuItemClasses} text-destructive-ink focus:text-destructive-ink data-highlighted:text-destructive-ink`}
            onClick={() => void store.removeMicrobit(instance.id)}
          >
            <Trash2 aria-hidden="true" />
            Delete this micro:bit
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </h2>
  );
}
