import { useDocsSidebar } from "@wendoo/docs";
import { Blocks, BookOpen, House } from "lucide-react";
import { type ReactNode, useRef, useState, useSyncExternalStore } from "react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import type { ProjectActions } from "@/hooks/use-project-actions";
import { InlineRename } from "./InlineRename";
import { ProjectMenu } from "./project/ProjectMenu";
import { hasTabs, type ProjectLayout } from "./project/project-layout";
import { RoundIconButton } from "./project/RoundIconButton";

interface ProjectHeaderProps {
  projectActions: ProjectActions;
  /** The libraries have a button of their own where there is room for it, and else stand in the project menu. */
  layout: ProjectLayout;
  /**
   * Where it stands: across the `top`; as the ends of the `rail` at the left, whose
   * grid is that of the element around it, without the project's name; or `away`, out
   * of sight and reach.
   */
  place: "top" | "rail" | "away";
  /** What stands before the documentation. */
  children?: ReactNode;
}

const kPlaceClasses = {
  top: "flex h-16 shrink-0 items-center gap-1.5 pr-5 phone:h-14 phone:gap-0.5 phone:pr-1.5 sideways:h-14 sideways:gap-0.5 sideways:pr-1.5",
  rail: "contents",
  away: "hidden",
} as const;

/** The top row of the open project: the way home, its name with its rename, the libraries, the documentation and the project menu. */
export function ProjectHeader({ projectActions, layout, place, children }: ProjectHeaderProps) {
  const store = useMicrobitSimEnvironment();
  const projectName = useSyncExternalStore(store.subscribeToActiveProject, store.getActiveProjectName);
  const { toggle: toggleDocs, isOpen: isDocsOpen } = useDocsSidebar();
  const [isLibrariesOpen, setIsLibrariesOpen] = useState(false);
  const librariesButtonRef = useRef<HTMLButtonElement>(null);
  const isRail = place === "rail";
  const hasLibrariesButton = !hasTabs(layout);
  return (
    <header
      data-place={place}
      className={`${kPlaceClasses[place]} ${store.chrome.showHome ? "pl-3 phone:pl-1.5 sideways:pl-1.5" : "pl-5"}`}
    >
      {store.chrome.showHome && (
        <div className={isRail ? "row-start-1 mt-1.5 flex justify-center" : "flex"}>
          <RoundIconButton
            icon={House}
            label="Home"
            data-testid="home-button"
            // Not `disabled`, which would drop the keyboard while the project closes. The action itself does nothing then.
            aria-disabled={projectActions.isChanging}
            onClick={projectActions.goHome}
          />
        </div>
      )}
      <div className={isRail ? "hidden" : "flex min-w-0"}>
        <InlineRename value={projectName} ariaLabel="project name" onRename={(name) => store.renameProject(name)} />
      </div>
      <div
        className={
          isRail ? "row-start-3 mb-1.5 flex flex-col items-center self-end" : "ml-auto flex items-center gap-1"
        }
      >
        {children}
        {hasLibrariesButton && (
          <RoundIconButton
            ref={librariesButtonRef}
            icon={Blocks}
            label="Libraries"
            data-testid="libraries-button"
            aria-haspopup="dialog"
            onClick={() => setIsLibrariesOpen(true)}
          />
        )}
        <RoundIconButton
          icon={BookOpen}
          label="Docs"
          data-testid="docs-button"
          aria-expanded={isDocsOpen}
          aria-controls="docs-sidebar"
          onClick={toggleDocs}
        />
        <ProjectMenu
          projectActions={projectActions}
          hasLibraries={!hasLibrariesButton}
          librariesButtonRef={librariesButtonRef}
          isLibrariesOpen={isLibrariesOpen}
          onLibrariesOpenChange={setIsLibrariesOpen}
        />
      </div>
    </header>
  );
}
