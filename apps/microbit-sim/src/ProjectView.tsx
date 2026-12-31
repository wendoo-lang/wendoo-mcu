import { useInsetSurfaceRef } from "@wendoo/ui/ui/dialog";
import { useEffect, useState, useSyncExternalStore } from "react";
import { ProjectHeader } from "./components/ProjectHeader";
import { AllMicrobits } from "./components/project/AllMicrobits";
import { OneMicrobit } from "./components/project/OneMicrobit";
import { useMicrobitSimEnvironment } from "./contexts/microbit-sim-environment";
import type { ProjectActions } from "./hooks/use-project-actions";
import { BrainDeploy } from "./services/brain-deploy";
import { isWebUsbSupported, microbitFlasher } from "./services/microbit-flasher";

/**
 * The open project under its header: one of its micro:bits beside its brain, or
 * all of them in the frames of their brains, as the store says. The heading of
 * what is shown takes the keyboard as it comes, and after Edit the rules do. An
 * open documentation panel takes its width from the page.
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

  const showAll = () => {
    setRulesTakeKeyboard(false);
    store.showAllMicrobits();
  };
  const edit = (show: (id: string) => void) => (id: string) => {
    setRulesTakeKeyboard(true);
    show(id);
  };

  return (
    <div
      ref={insetRef}
      className={`flex flex-col bg-background pr-(--docs-panel-inset) text-foreground ${view === "all" ? "h-dvh" : "min-h-dvh min-[960px]:h-dvh"}`}
    >
      <ProjectHeader projectActions={projectActions} />
      <div className="@container/project flex min-h-0 grow flex-col">
        {view === "one" ? (
          shown && (
            <OneMicrobit instance={shown} deploy={deploy} rulesTakeKeyboard={rulesTakeKeyboard} onShowAll={showAll} />
          )
        ) : (
          <AllMicrobits
            deploy={deploy}
            onEditBrain={edit((id) => store.showBrain(id))}
            onOpenMicrobit={edit((id) => store.showMicrobit(id))}
          />
        )}
      </div>
    </div>
  );
}
