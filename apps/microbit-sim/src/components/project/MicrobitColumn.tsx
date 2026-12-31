import { type EditedBrain, EditedBrainProvider } from "@wendoo/ui";
import { LayoutGrid } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import type { BrainDeploy } from "@/services/brain-deploy";
import type { AssistantSize } from "@/services/microbit-sim-environment-store";
import { microbitLabel, microbitLabelParts } from "@/services/project-microbits";
import type { SimulatorInstance } from "@/services/simulator";
import { AssistantSidePanel } from "./AssistantSidePanel";
import { DeployButton } from "./DeployButton";
import { LiveBoard } from "./LiveBoard";
import { Mat } from "./Mat";
import { MicrobitMenu } from "./MicrobitMenu";
import { MicrobitTitle } from "./MicrobitTitle";
import { RoundIconButton } from "./RoundIconButton";
import { SmallLiveBoard } from "./SmallLiveBoard";

interface MicrobitColumnProps {
  /** The micro:bit shown. */
  instance: SimulatorInstance;
  /** Its brain as the editor stands it, which the assistant works on. Undefined until the editor does. */
  editedBrain: EditedBrain | undefined;
  deploy: BrainDeploy;
  /** Whether the heading takes the keyboard as the column comes. */
  takesKeyboard: boolean;
  onShowAll: () => void;
}

/**
 * The left column of the view of one: the micro:bit's heading with its controls,
 * its live board, and the assistant's panel under it, whose size says how large
 * the board is. The panel's request box stays in its place at every size. While no
 * provider is in use the panel is folded. The column takes its measures from the
 * width of the `project` container.
 */
export function MicrobitColumn({ instance, editedBrain, deploy, takesKeyboard, onShowAll }: MicrobitColumnProps) {
  const store = useMicrobitSimEnvironment();
  const brains = useSyncExternalStore(store.subscribeToBrains, store.getBrains);
  const instances = useSyncExternalStore(store.simulator.subscribeToInstances, store.simulator.getInstances);
  const { providers } = store.assistant;
  const hasProvider = useSyncExternalStore(providers.subscribe, () => providers.getState().inUse !== undefined);
  const [chosenSize, setChosenSize] = useState(store.assistantSize);
  const size = hasProvider ? chosenSize : "folded";
  const setSize = (next: AssistantSize) => {
    store.assistantSize = next;
    setChosenSize(next);
  };
  const scrollerRef = useRef<HTMLDivElement>(null);
  // In a very low window the open panel does not fit. The foot of the column stays in sight, and so the box in its place.
  // biome-ignore lint/correctness/useExhaustiveDependencies: each size has a height of its own.
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (scroller) {
      scroller.scrollTop = scroller.scrollHeight;
    }
  }, [size]);
  const titleRef = useRef<HTMLButtonElement>(null);
  const takesKeyboardRef = useRef(takesKeyboard);
  useEffect(() => {
    if (takesKeyboardRef.current) {
      titleRef.current?.focus({ preventScroll: true });
    }
  }, []);
  const { brainId } = instance;
  const brainName = brains.find(({ id }) => id === brainId)?.name ?? "";
  const ofBrain = instances.filter((other) => other.brainId === brainId);
  const label = microbitLabel(microbitLabelParts(instance, ofBrain, brainName));
  return (
    <Mat aria-label="micro:bit" className="pb-15.5">
      <div
        ref={scrollerRef}
        className="flex min-h-0 grow flex-col gap-3 overflow-y-auto px-4.5 pt-3.5 @min-[1100px]/project:px-7"
      >
        <div className="flex shrink-0 items-center gap-1 @min-[1100px]/project:gap-2">
          <MicrobitTitle ref={titleRef} instance={instance} ofBrain={ofBrain} brainName={brainName} />
          <DeployButton deploy={deploy} brain={{ id: brainId, name: brainName }} look="word-first" />
          <RoundIconButton
            icon={LayoutGrid}
            label="Show all micro:bits"
            data-testid="show-all-microbits"
            onClick={onShowAll}
          />
          <MicrobitMenu instance={instance} label="More for this micro:bit" />
        </div>
        {/* Below 960 px this has one height at every size, so that the box stays in its place there too. */}
        <div className="flex min-h-133 grow flex-col gap-3 min-[960px]:min-h-auto">
          {size === "full" ? (
            <SmallLiveBoard
              key={instance.id}
              instance={instance}
              label={label}
              onShowWhole={() => {
                setSize("open");
                titleRef.current?.focus({ preventScroll: true });
              }}
            />
          ) : (
            // In a window too low for the board and the open panel, the board is narrower at both sizes.
            <div className="relative z-1 mx-auto mb-1.5 w-59 shrink-0 drop-shadow-[0_8px_0_var(--color-band-shade)] @min-[1100px]/project:w-86 min-[960px]:[@media(height<742px)]:w-55!">
              <LiveBoard key={instance.id} instance={instance} label={label} fingerTurnsBoard />
            </div>
          )}
          <div
            className={`grow basis-0 [--color-background:var(--color-band-field)] [--color-border:var(--color-band-border)] [--color-brain-desk-from:var(--color-band-shade)] [--color-brain-desk-to:var(--color-band-shade)] [--color-input:var(--color-band-dash)] [--radius-lg:1rem] ${size === "folded" ? "min-h-34" : "min-h-62"}`}
          >
            <EditedBrainProvider value={editedBrain}>
              <AssistantSidePanel size={size} onSizeChange={setSize} />
            </EditedBrainProvider>
          </div>
        </div>
      </div>
    </Mat>
  );
}
