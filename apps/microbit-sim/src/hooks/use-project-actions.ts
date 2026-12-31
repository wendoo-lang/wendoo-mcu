import { AppHostError } from "@wendoo/app-host";
import { pickFile, toast } from "@wendoo/ui";
import { useMemo, useRef, useState } from "react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import type { MicrobitSimEnvironmentStore } from "@/services/microbit-sim-environment-store";
import type { ShippedExample } from "@/services/shipped-examples";

/** What a person does with projects and their files, on the home screen and in the open project. */
export interface ProjectActions {
  /** Whether a project is being opened or closed. Until it is done, asking for another change does nothing. */
  readonly isChanging: boolean;
  openProject(id: string): void;
  createProject(): void;
  /** Copy the shipped example `example` into the person's projects and open the copy. */
  openExample(example: ShippedExample): void;
  /** Have the person choose a file, and open the project it holds. */
  importProject(): void;
  /** Have the person choose a `.brain` file, add its brain to the open project, and show it. */
  importBrain(): void;
  deleteProject(id: string): void;
  /** Save and close the open project, which leads to the home screen. */
  goHome(): void;
}

/** Runs `work` unless a change of project it began before is still under way, and reports its failure. */
type RunChange = (work: () => Promise<void>, failureText: (error: unknown) => string) => Promise<void>;

/** The actions over the page's store. Use it once, above both views, so that one change is made at a time. */
export function useProjectActions(): ProjectActions {
  const store = useMicrobitSimEnvironment();
  const [isChanging, setIsChanging] = useState(false);
  const isChangingRef = useRef(false);
  const actions = useMemo(
    () =>
      createActions(store, async (work, failureText) => {
        if (isChangingRef.current) {
          return;
        }
        isChangingRef.current = true;
        setIsChanging(true);
        try {
          await work();
        } catch (error) {
          toast.error(failureText(error));
        }
        isChangingRef.current = false;
        setIsChanging(false);
      }),
    [store]
  );
  return useMemo(() => ({ ...actions, isChanging }), [actions, isChanging]);
}

function openFailureText(error: unknown): string {
  return error instanceof AppHostError && error.code === "PROJECT_ALREADY_OPEN_IN_ANOTHER_TAB"
    ? "This project is already open in another tab"
    : "Failed to open project";
}

function createActions(store: MicrobitSimEnvironmentStore, runChange: RunChange): Omit<ProjectActions, "isChanging"> {
  return {
    openProject: (id) => void runChange(() => store.switchProject(id), openFailureText),
    createProject: () =>
      void runChange(
        () => store.createProject(),
        () => "Failed to create project"
      ),
    openExample: (example) =>
      void runChange(
        () => store.openCopyOfExample(example),
        () => "Failed to open example"
      ),
    importProject: () =>
      void pickFile(".wendoo,.json").then((file) => {
        if (!file) {
          return;
        }
        return runChange(
          () => importFrom(store, file),
          (error) => (error instanceof Error ? error.message : "Failed to import project")
        );
      }),
    importBrain: () =>
      void pickFile(".brain").then(async (file) => {
        if (!file) {
          return;
        }
        try {
          const brainId = await store.importBrain(file);
          store.phoneTab = "brain";
          store.showBrain(brainId);
          toast.success("Brain imported");
        } catch {
          toast.error("Could not import brain");
        }
      }),
    deleteProject: (id) =>
      void store.deleteProject(id).catch(() => {
        toast.error("Failed to delete project");
      }),
    goHome: () =>
      void runChange(
        () => store.closeProject(),
        () => "This project could not be saved, so it is still open"
      ),
  };
}

async function importFrom(store: MicrobitSimEnvironmentStore, file: File): Promise<void> {
  const { success, diagnostics } = await store.importProject(file);
  if (!success) {
    toast.error(diagnostics.find(({ severity }) => severity === "error")?.message ?? "Import failed");
    return;
  }
  const warnings = diagnostics.filter(({ severity }) => severity === "warning");
  if (warnings.length > 0) {
    toast.warning(`Imported with ${warnings.length} warning(s)`, {
      description: warnings.map(({ message }) => message).join("\n"),
    });
  } else {
    toast.success("Project imported");
  }
}
