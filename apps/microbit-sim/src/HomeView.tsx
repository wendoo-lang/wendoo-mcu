import { useDocsSidebar } from "@wendoo/docs";
import { type ExampleCardItem, type ProjectCardItem, ProjectGroups } from "@wendoo/ui";
import { BookOpen, type LucideIcon, SlidersHorizontal } from "lucide-react";
import { type ComponentProps, type RefObject, useMemo, useState } from "react";
import { BoardsDrawing } from "./components/BoardsDrawing";
import { HomeBand } from "./components/home/HomeBand";
import { SettingsDialog } from "./components/SettingsDialog";
import { WendooLogotype } from "./components/WendooLogo";
import { useMicrobitSimEnvironment } from "./contexts/microbit-sim-environment";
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

const FOOTER_LINKS = [
  { label: "wendoo.com", href: "https://wendoo.com" },
  { label: "GitHub", href: "https://github.com/wendoo-lang/wendoo-lang" },
  { label: "Wendoo Ecosystem Simulator", href: "https://ecosim.playwendoo.com" },
] as const;

interface HomeViewProps {
  projectActions: ProjectActions;
  /** Set to the element that takes the keyboard when the app comes to this view. */
  arrivalRef: RefObject<HTMLHeadingElement | null>;
}

/**
 * The home screen, while no project is open: a micro:bit to try, the projects
 * stored in this browser once there is one, the examples, and the ways to add a project.
 */
export function HomeView({ projectActions, arrivalRef }: HomeViewProps) {
  const store = useMicrobitSimEnvironment();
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
    <>
      <div data-home className="min-h-screen bg-background text-foreground">
        <header className="mx-auto flex min-h-16 w-full max-w-[77.5rem] items-center gap-3.5 px-6 low:min-h-13">
          {/* The area to tap grows around the link, so that the header keeps its height. */}
          <a
            href="https://wendoo.com"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="wendoo.com (opens in a new tab)"
            className="relative rounded-sm transition-opacity hover:opacity-80 pointer-coarse:min-h-0 pointer-coarse:before:absolute pointer-coarse:before:-inset-x-1 pointer-coarse:before:-inset-y-2.5"
          >
            <WendooLogotype className="block h-6.5 w-auto" />
          </a>
          <h1 ref={arrivalRef} tabIndex={-1} className="text-[1.0625rem] font-semibold outline-none">
            micro:bit
          </h1>
          <div className="ml-auto flex gap-1">
            <HeaderButton
              icon={BookOpen}
              label="Docs"
              data-testid="docs-button"
              aria-expanded={isDocsOpen}
              aria-controls="docs-sidebar"
              onClick={toggleDocs}
            />
            <HeaderButton
              icon={SlidersHorizontal}
              label="Settings"
              data-testid="settings-button"
              onClick={() => setIsSettingsOpen(true)}
            />
          </div>
        </header>
        <main aria-label="Home">
          <HomeBand
            assistant={store.assistant}
            onCreate={createProject}
            isBusy={isChanging}
            isPageReady={cards !== undefined}
          />
          <div className="mx-auto w-full max-w-[77.5rem] px-6 pt-12 pb-16">
            {cards && (
              <ProjectGroups
                title="Your projects"
                note="Saved in this browser."
                projects={cards}
                hideWhenEmpty
                onOpen={openProject}
                onDelete={deleteProject}
                onCreate={createProject}
                createNote="Starts with a small working brain"
                onImport={importProject}
                isBusy={isChanging}
                examples={{
                  title: "Examples",
                  note: "Opening one makes a copy in your projects.",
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
          </div>
        </main>
        <footer className="border-t border-border">
          <div className="mx-auto flex w-full max-w-[77.5rem] flex-wrap gap-x-7 gap-y-2.5 px-6 pt-5.5 pb-6.5 text-[0.9375rem]">
            {FOOTER_LINKS.map(({ label, href }) => (
              <a
                key={href}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center text-foreground/85 underline underline-offset-4 hover:text-foreground"
              >
                {label}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            ))}
          </div>
        </footer>
      </div>
      {isSettingsOpen && <SettingsDialog onClose={() => setIsSettingsOpen(false)} />}
    </>
  );
}

/** A button of the home screen's header, whose label goes out of sight on a narrow screen. */
function HeaderButton({
  icon: Icon,
  label,
  ...props
}: { icon: LucideIcon; label: string } & Omit<ComponentProps<"button">, "type" | "className" | "children">) {
  return (
    <button
      {...props}
      type="button"
      className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-full px-3 text-[0.9375rem] font-medium transition-colors hover:bg-foreground/10"
    >
      <Icon className="size-5" aria-hidden="true" />
      <span className="max-[30rem]:sr-only">{label}</span>
    </button>
  );
}
