import { useDocsSidebar } from "@wendoo/docs";
import { BookOpen, House } from "lucide-react";
import { useSyncExternalStore } from "react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import type { ProjectActions } from "@/hooks/use-project-actions";
import { InlineRename } from "./InlineRename";
import { ProjectMenu } from "./project/ProjectMenu";
import { RoundIconButton } from "./project/RoundIconButton";

/** The top row of the open project: the way home, its name with its rename, the documentation and the project menu. */
export function ProjectHeader({ projectActions }: { projectActions: ProjectActions }) {
  const store = useMicrobitSimEnvironment();
  const projectName = useSyncExternalStore(store.subscribeToActiveProject, store.getActiveProjectName);
  const { toggle: toggleDocs, isOpen: isDocsOpen } = useDocsSidebar();
  return (
    <header className={`flex h-16 shrink-0 items-center gap-1.5 pr-5 ${store.chrome.showHome ? "pl-3" : "pl-5"}`}>
      {store.chrome.showHome && (
        <RoundIconButton
          icon={House}
          label="Home"
          data-testid="home-button"
          // Not `disabled`, which would drop the keyboard while the project closes. The action itself does nothing then.
          aria-disabled={projectActions.isChanging}
          onClick={projectActions.goHome}
        />
      )}
      <InlineRename value={projectName} ariaLabel="project name" onRename={(name) => store.renameProject(name)} />
      <div className="ml-auto flex items-center gap-1">
        <RoundIconButton
          icon={BookOpen}
          label="Docs"
          data-testid="docs-button"
          aria-expanded={isDocsOpen}
          aria-controls="docs-sidebar"
          onClick={toggleDocs}
        />
        <ProjectMenu projectActions={projectActions} />
      </div>
    </header>
  );
}
