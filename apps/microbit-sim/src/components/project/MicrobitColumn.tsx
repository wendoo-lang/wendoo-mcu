import { LayoutGrid } from "lucide-react";
import { type ReactNode, useEffect, useRef, useSyncExternalStore } from "react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import type { BrainDeploy } from "@/services/brain-deploy";
import { microbitLabel } from "@/services/project-microbits";
import type { SimulatorInstance } from "@/services/simulator";
import { WendooLogotype } from "../WendooLogo";
import { DeployButton } from "./DeployButton";
import { LiveBoard } from "./LiveBoard";
import { MicrobitMenu } from "./MicrobitMenu";
import { MicrobitTitle } from "./MicrobitTitle";
import { RoundIconButton } from "./RoundIconButton";

interface MicrobitColumnProps {
  /** The micro:bit shown. */
  instance: SimulatorInstance;
  deploy: BrainDeploy;
  /** Whether the heading takes the keyboard as the column comes. */
  takesKeyboard: boolean;
  onShowAll: () => void;
  /** The assistant's panel, which fills what the board leaves and scrolls inside itself. */
  children: ReactNode;
}

/**
 * The left column of the view of one: the micro:bit's heading with its controls,
 * its live board, and the assistant's panel under it. It takes its measures from
 * the width of the `project` container.
 */
export function MicrobitColumn({ instance, deploy, takesKeyboard, onShowAll, children }: MicrobitColumnProps) {
  const store = useMicrobitSimEnvironment();
  const brains = useSyncExternalStore(store.subscribeToBrains, store.getBrains);
  const instances = useSyncExternalStore(store.simulator.subscribeToInstances, store.simulator.getInstances);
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
  return (
    <section
      aria-label="micro:bit"
      className="relative isolate flex min-h-0 min-w-0 flex-col bg-band bg-[linear-gradient(var(--color-band-grid)_1px,transparent_1px),linear-gradient(90deg,var(--color-band-grid)_1px,transparent_1px)] bg-size-[40px_40px] pb-15.5 text-band-foreground"
    >
      <WendooLogotype className="pointer-events-none absolute bottom-5 left-6 -z-10 h-7.5 w-auto text-white/24" />
      <div className="flex min-h-0 grow flex-col gap-3 overflow-y-auto px-4.5 pt-3.5 @min-[1100px]/project:px-7">
        <div className="flex shrink-0 items-center gap-1 @min-[1100px]/project:gap-2">
          <MicrobitTitle ref={titleRef} instance={instance} ofBrain={ofBrain} brainName={brainName} />
          <DeployButton deploy={deploy} brainId={brainId} />
          <RoundIconButton
            icon={LayoutGrid}
            label="Show all micro:bits"
            data-testid="show-all-microbits"
            onClick={onShowAll}
          />
          <MicrobitMenu instance={instance} />
        </div>
        <div className="relative z-1 mx-auto mb-1.5 w-59 shrink-0 drop-shadow-[0_8px_0_var(--color-band-shade)] @min-[1100px]/project:w-86">
          <LiveBoard
            key={instance.id}
            instance={instance}
            label={microbitLabel(instance, ofBrain, brainName)}
            fingerTurnsBoard
          />
        </div>
        <div className="min-h-80 grow basis-0 min-[960px]:min-h-56 [--color-border:var(--color-band-border)] [--color-brain-desk-from:var(--color-band-shade)] [--color-brain-desk-to:var(--color-band-shade)] [--radius-lg:1rem]">
          {children}
        </div>
      </div>
    </section>
  );
}
