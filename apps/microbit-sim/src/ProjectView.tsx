import { Button } from "@wendoo/ui";
import { useInsetSurfaceRef } from "@wendoo/ui/ui/dialog";
import { ArrowLeft } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { BrainList } from "./components/BrainList";
import { ProjectHeader } from "./components/ProjectHeader";
import { OneMicrobit } from "./components/project/OneMicrobit";
import { Simulator } from "./components/Simulator";
import { useMicrobitSimEnvironment } from "./contexts/microbit-sim-environment";
import type { ProjectActions } from "./hooks/use-project-actions";
import { BrainDeploy } from "./services/brain-deploy";
import { isWebUsbSupported, microbitFlasher } from "./services/microbit-flasher";

/**
 * The open project under its header: one of its micro:bits beside its brain, or
 * all its brains and micro:bits, as the store says. The heading of what is shown
 * takes the keyboard as it comes, and after Edit the rules do. An open
 * documentation panel takes its width from the page.
 */
export function ProjectView({ projectActions }: { projectActions: ProjectActions }) {
  const store = useMicrobitSimEnvironment();
  const view = useSyncExternalStore(store.subscribeToMicrobitView, store.getMicrobitView);
  const shown = useSyncExternalStore(store.subscribeToMicrobitView, store.getShownMicrobit);
  const [deploy] = useState(() => new BrainDeploy(store, microbitFlasher, isWebUsbSupported()));
  const [rulesTakeKeyboard, setRulesTakeKeyboard] = useState(false);
  const insetRef = useInsetSurfaceRef<HTMLDivElement>(null);

  // Browsers block the Web Audio API until a user gesture; unlock sim audio on the first interaction.
  useEffect(() => {
    const unlock = () => store.unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [store]);

  useEffect(() => store.onProjectUnloading(() => setRulesTakeKeyboard(false)), [store]);

  const turnToHeading = (turn: () => void) => () => {
    setRulesTakeKeyboard(false);
    turn();
  };
  const edit = (show: (id: string) => void) => (id: string) => {
    setRulesTakeKeyboard(true);
    show(id);
  };

  return (
    <div
      ref={insetRef}
      className="flex min-h-dvh flex-col bg-background pr-(--docs-panel-inset) text-foreground min-[960px]:h-dvh"
    >
      <ProjectHeader projectActions={projectActions} />
      <div className="@container/project flex grow flex-col min-[960px]:min-h-0">
        {view === "one" ? (
          shown && (
            <OneMicrobit
              instance={shown}
              deploy={deploy}
              rulesTakeKeyboard={rulesTakeKeyboard}
              onShowAll={turnToHeading(() => store.showAllMicrobits())}
            />
          )
        ) : (
          <main className="grow p-4 min-[960px]:overflow-y-auto sm:p-6">
            <div className="mx-auto w-full max-w-7xl">
              {shown && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid="show-one-microbit"
                  className="mb-6"
                  onClick={turnToHeading(() => store.showMicrobit(shown.id))}
                >
                  <ArrowLeft />
                  Back to one micro:bit
                </Button>
              )}
              <div className="grid grid-cols-1 items-start gap-8 @min-[64rem]/project:grid-cols-2">
                <BrainList
                  deploy={deploy}
                  onEditBrain={edit((id) => store.showBrain(id))}
                  onImportBrain={projectActions.importBrain}
                />
                <Simulator onEditMicrobit={edit((id) => store.showMicrobit(id))} />
              </div>
            </div>
          </main>
        )}
      </div>
    </div>
  );
}
