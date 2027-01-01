import type { AssistantNews } from "@wendoo/assistant-panel";
import { type EditedBrain, EditedBrainProvider } from "@wendoo/ui";
import { LayoutGrid } from "lucide-react";
import { Activity, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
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
import type { ColumnParts } from "./project-layout";
import { RoundIconButton } from "./RoundIconButton";
import { SmallLiveBoard } from "./SmallLiveBoard";

interface MicrobitColumnProps {
  /** The micro:bit shown. */
  instance: SimulatorInstance;
  /** Its brain as the editor stands it, which the assistant works on. Undefined until the editor does. */
  editedBrain: EditedBrain | undefined;
  deploy: BrainDeploy;
  parts: ColumnParts;
  /** Classes that place the assistant's panel where it has the view to itself. */
  assistantPlace: string;
  assistantSize: AssistantSize;
  /** Hears of the size the person gives the panel. Absent for a panel of one size. */
  onAssistantSizeChange: ((size: AssistantSize) => void) | undefined;
  /** Whether the panel can be `full`. */
  hasFullSize: boolean;
  news: AssistantNews | undefined;
  /** Whether the heading takes the keyboard as the column comes. */
  takesKeyboard: boolean;
  /** Asked for the whole board, from the small one. */
  onShowBoard: () => void;
  onShowAll: () => void;
}

/**
 * What the view of one stands beside the brain editor: the micro:bit's heading with
 * its controls, its live board, and the assistant's panel. In the wide layout they
 * are a column, in which the panel's request box stays in its place at every size.
 * In the others this is the ground of the whole view, with the editor over it. All
 * stays mounted while `parts` leaves it out.
 */
export function MicrobitColumn({
  instance,
  editedBrain,
  deploy,
  parts,
  assistantPlace,
  assistantSize,
  onAssistantSizeChange,
  hasFullSize,
  news,
  takesKeyboard,
  onShowBoard,
  onShowAll,
}: MicrobitColumnProps) {
  const store = useMicrobitSimEnvironment();
  const brains = useSyncExternalStore(store.subscribeToBrains, store.getBrains);
  const instances = useSyncExternalStore(store.simulator.subscribeToInstances, store.simulator.getInstances);
  const { hasBoard, hasHeading, hasSmallBoard, hasAssistant } = parts;
  const scrollerRef = useRef<HTMLDivElement>(null);
  // In a very low window the open panel does not fit under the board. The foot of the column stays in sight, and so the box in its place.
  // biome-ignore lint/correctness/useExhaustiveDependencies: each size has a height of its own.
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (scroller && hasFullSize) {
      scroller.scrollTop = scroller.scrollHeight;
    }
  }, [assistantSize, hasFullSize]);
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
  const labelParts = microbitLabelParts(instance, ofBrain, brainName);
  const label = microbitLabel(labelParts);
  const room = assistantSize === "folded" ? "wide:min-h-34" : "wide:min-h-62";
  return (
    <Mat
      aria-label="micro:bit"
      className="wide:pb-15.5 small:absolute small:inset-0"
      logoClassName="phone:left-4 sideways:right-4.5 sideways:left-auto upright:top-[calc(var(--board-top)-2.875rem)] upright:bottom-auto upright:[@container(height<55rem)]:hidden"
    >
      <div
        ref={scrollerRef}
        className="flex min-h-0 flex-col wide:grow wide:gap-3 wide:overflow-y-auto wide:px-4.5 wide:pt-3.5 wide:@min-[1100px]/project:px-7 phone:h-full phone:gap-2.75 phone:overflow-y-auto phone:px-4 phone:pt-2.5 upright:h-(--board-top) upright:gap-2.5 upright:px-6 upright:pt-3 upright:pb-3.5 sideways:h-full sideways:flex-row-reverse sideways:items-start sideways:gap-6 sideways:px-4.5 sideways:py-4"
      >
        <div
          className={`flex shrink-0 items-center gap-1 wide:@min-[1100px]/project:gap-2 sideways:min-w-0 sideways:flex-1 sideways:flex-wrap sideways:gap-y-3.5 sideways:*:first:ml-0 sideways:*:first:basis-full ${hasHeading ? "" : "invisible"}`}
        >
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
        <div className="flex wide:grow wide:flex-col wide:gap-3 phone:justify-center upright:min-h-0 upright:grow upright:grid upright:grid-cols-[var(--board-width)_minmax(0,1fr)] upright:gap-6">
          {hasSmallBoard && (
            <SmallLiveBoard
              key={instance.id}
              instance={instance}
              label={labelParts}
              onShowWhole={() => {
                flushSync(onShowBoard);
                titleRef.current?.focus({ preventScroll: true });
              }}
            />
          )}
          {/* Out of sight the board lets go of what is held on it, and follows its micro:bit no more. */}
          <Activity mode={hasBoard ? "visible" : "hidden"}>
            {/* In a window too low for the board and the open panel under it, the board is narrower at both sizes. */}
            <div
              data-testid="whole-board"
              className="relative z-1 shrink-0 self-start drop-shadow-[0_8px_0_var(--color-band-shade)] wide:mx-auto wide:mb-1.5 wide:w-59 wide:@min-[1100px]/project:w-86 wide:[@media(height<742px)]:w-55! small:w-(--board-width)"
            >
              <LiveBoard key={instance.id} instance={instance} label={label} fingerTurnsBoard />
            </div>
          </Activity>
          <div
            data-testid="assistant-place"
            className={`[--color-background:var(--color-band-field)] [--color-border:var(--color-band-border)] [--color-brain-desk-from:var(--color-band-shade)] [--color-brain-desk-to:var(--color-band-shade)] [--color-input:var(--color-band-dash)] [--radius-lg:1rem] wide:grow wide:basis-0 upright:col-start-2 upright:row-start-1 upright:min-h-0 ${room} ${assistantPlace} ${hasAssistant ? "" : "invisible"}`}
          >
            <EditedBrainProvider value={editedBrain}>
              <AssistantSidePanel
                size={assistantSize}
                onSizeChange={onAssistantSizeChange}
                hasFullSize={hasFullSize}
                news={news}
              />
            </EditedBrainProvider>
          </div>
        </div>
      </div>
    </Mat>
  );
}
