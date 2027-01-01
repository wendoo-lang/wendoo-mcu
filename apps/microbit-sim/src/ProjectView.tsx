import type { OpenTilePicker } from "@wendoo/ui";
import { useInsetSurfaceRef } from "@wendoo/ui/ui/dialog";
import { useOnScreenKeyboard } from "@wendoo/ui/ui/use-on-screen-keyboard";
import { useEffect, useState, useSyncExternalStore } from "react";
import { ProjectHeader } from "./components/ProjectHeader";
import { AddBrainButton } from "./components/project/AddBrainButton";
import { AllMicrobits } from "./components/project/AllMicrobits";
import { OneMicrobit } from "./components/project/OneMicrobit";
import { hasTabs, useProjectLayout } from "./components/project/project-layout";
import { useMicrobitSimEnvironment } from "./contexts/microbit-sim-environment";
import type { ProjectActions } from "./hooks/use-project-actions";
import { BrainDeploy } from "./services/brain-deploy";
import { isWebUsbSupported, microbitFlasher } from "./services/microbit-flasher";

/** The page's columns and rows while the header and the tabs of the view of one are the rail of a phone held sideways. */
const kRailClasses = "grid grid-cols-[5.25rem_minmax(0,1fr)] grid-rows-[auto_minmax(0,auto)_minmax(0,1fr)] gap-y-0.75";

/**
 * The open project under its header: one of its micro:bits beside its brain, or
 * all of them in the frames of their brains, as the store says, in the layout that
 * the window has room for. The heading of what is shown takes the keyboard as it
 * comes, and after Edit the rules do. The page fills what is in sight: it gives up
 * what an open documentation panel, an on-screen keyboard, and a phone's notch and
 * home bar take.
 */
export function ProjectView({ projectActions }: { projectActions: ProjectActions }) {
  const store = useMicrobitSimEnvironment();
  const view = useSyncExternalStore(store.subscribeToMicrobitView, store.getMicrobitView);
  const shown = useSyncExternalStore(store.subscribeToMicrobitView, store.getShownMicrobit);
  const [deploy] = useState(() => new BrainDeploy(store, microbitFlasher, isWebUsbSupported()));
  const [rulesTakeKeyboard, setRulesTakeKeyboard] = useState(false);
  const layout = useProjectLayout();
  const [tilePicker, setTilePicker] = useState<OpenTilePicker | undefined>();
  const isTyping = useOnScreenKeyboard();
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
  const editBrain = (id: string) => {
    store.phoneTab = "brain";
    setRulesTakeKeyboard(true);
    store.showBrain(id);
  };
  const openMicrobit = (id: string) => {
    store.phoneTab = "microbit";
    // A phone shows the micro:bit without its rules.
    setRulesTakeKeyboard(!hasTabs(layout));
    store.showMicrobit(id);
  };

  const isInRail = layout === "sideways" && view === "one";
  const isRailAway = isInRail && (tilePicker !== undefined || isTyping);
  return (
    <div
      ref={insetRef}
      data-layout={layout}
      className={`mt-(--viewport-pan,0px) h-[calc(100dvh-var(--keyboard-inset,0px)-var(--viewport-pan,0px))] overflow-hidden bg-background pt-[env(safe-area-inset-top)] pr-[max(var(--docs-panel-inset),env(safe-area-inset-right))] pb-[max(0px,env(safe-area-inset-bottom)-var(--keyboard-inset,0px))] pl-[env(safe-area-inset-left)] text-foreground ${isInRail && !isRailAway ? kRailClasses : "flex flex-col"}`}
    >
      <ProjectHeader
        projectActions={projectActions}
        layout={layout}
        place={isRailAway ? "away" : isInRail ? "rail" : "top"}
      >
        {/* A project without brains has the button in the middle of the page. */}
        {layout === "sideways" && view === "all" && shown && <AddBrainButton onAdded={editBrain} />}
      </ProjectHeader>
      {view === "one" ? (
        shown && (
          <OneMicrobit
            instance={shown}
            deploy={deploy}
            layout={layout}
            tilePicker={tilePicker}
            onTilePicker={setTilePicker}
            isTyping={isTyping}
            rulesTakeKeyboard={rulesTakeKeyboard}
            onShowAll={showAll}
          />
        )
      ) : (
        <AllMicrobits deploy={deploy} layout={layout} onEditBrain={editBrain} onOpenMicrobit={openMicrobit} />
      )}
    </div>
  );
}
