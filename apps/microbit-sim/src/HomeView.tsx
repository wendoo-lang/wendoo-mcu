import { useDocsSidebar } from "@wendoo/docs";
import { Button, type ExampleCardItem, type ProjectCardItem, ProjectGroups } from "@wendoo/ui";
import { BookOpen, Settings } from "lucide-react";
import { type RefObject, useMemo, useState } from "react";
import { BoardsDrawing } from "./components/BoardsDrawing";
import { SettingsDialog } from "./components/SettingsDialog";
import { WendooLogotype } from "./components/WendooLogo";
import type { ProjectActions } from "./hooks/use-project-actions";
import { useProjectList } from "./hooks/use-project-list";
import { cardBoardColorOf, cardBoardsOf, cardGroundOf } from "./services/card-boards";
import { exampleWords, shippedExamples } from "./services/shipped-examples";

const EXAMPLE_CARDS = shippedExamples.map(
  (example): ExampleCardItem => ({
    id: example.id,
    ...exampleWords(example),
    drawing: (
      <BoardsDrawing {...cardBoardsOf(example.boards)} ground={example.ground} firstColor={example.firstColor} />
    ),
  })
);

interface HomeViewProps {
  projectActions: ProjectActions;
  /** Set to the element that takes the keyboard when the app comes to this view. */
  arrivalRef: RefObject<HTMLHeadingElement | null>;
}

/** The home screen, while no project is open: the projects stored in this browser, the ways to add one, and the examples. */
export function HomeView({ projectActions, arrivalRef }: HomeViewProps) {
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const { toggle: toggleDocs, isOpen: isDocsOpen } = useDocsSidebar();
  const projects = useProjectList();
  const cards = useMemo(
    () =>
      projects?.map(
        ({ manifest: { id, name, updatedAt }, boards }): ProjectCardItem => ({
          id,
          title: name,
          lastUsedAt: updatedAt,
          drawing: <BoardsDrawing {...boards} ground={cardGroundOf(id)} firstColor={cardBoardColorOf(id)} />,
        })
      ),
    [projects]
  );
  const { isChanging, openProject, createProject, openExample, importProject, deleteProject } = projectActions;

  return (
    <div className="min-h-screen">
      <header className="border-b border-border bg-header">
        <div
          aria-hidden="true"
          className="h-0.75 bg-linear-to-r from-(--strip-blue) via-(--strip-green) to-(--strip-teal)"
        />
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-y-2 px-4 py-3 sm:px-6">
          <h1 ref={arrivalRef} tabIndex={-1} className="flex items-baseline gap-2 text-base font-bold outline-none">
            <span className="sr-only">Wendoo</span>
            <WendooLogotype className="h-5 w-auto translate-y-[10.5%]" />
            <span aria-hidden="true">/</span>
            <span>micro:bit</span>
          </h1>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="docs-button"
              aria-label="Documentation"
              title="Documentation"
              aria-expanded={isDocsOpen}
              aria-controls="docs-sidebar"
              onClick={toggleDocs}
            >
              <BookOpen />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="settings-button"
              aria-label="Settings"
              title="Settings"
              onClick={() => setIsSettingsOpen(true)}
            >
              <Settings />
            </Button>
          </div>
        </div>
      </header>
      <main aria-label="Home" className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6">
        {cards && (
          <ProjectGroups
            title="Your projects"
            note="Saved in this browser."
            projects={cards}
            onOpen={openProject}
            onDelete={deleteProject}
            onCreate={createProject}
            createNote="Starts with a small working brain"
            onImport={importProject}
            isBusy={isChanging}
            examples={{
              title: "Examples",
              note: "Opening one of these makes a copy in your projects.",
              examples: EXAMPLE_CARDS,
              onOpen: (id) => {
                const example = shippedExamples.find((candidate) => candidate.id === id);
                if (example) {
                  openExample(example);
                }
              },
            }}
          />
        )}
      </main>
      {isSettingsOpen && <SettingsDialog onClose={() => setIsSettingsOpen(false)} />}
    </div>
  );
}
