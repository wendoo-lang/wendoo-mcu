import { DEFAULT_PROJECT_COLLECTION_ID, type ProjectManifest } from "@wendoo/app-host";
import { toast } from "@wendoo/ui";
import { useEffect, useState } from "react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import type { CardBoards } from "@/services/card-boards";

/** A project of the list, and what its card shows of its micro:bits. */
export interface ListedProject {
  readonly manifest: ProjectManifest;
  readonly boards: CardBoards;
}

/**
 * The stored projects with their boards, followed as this tab and others change
 * the list; undefined until they have loaded. When they cannot be read the list is empty and the
 * person is told.
 */
export function useProjectList(): readonly ListedProject[] | undefined {
  const store = useMicrobitSimEnvironment();
  const [projects, setProjects] = useState<readonly ListedProject[]>();
  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};
    let latest: readonly ProjectManifest[] | undefined;
    const showProjects = async (manifests: readonly ProjectManifest[]): Promise<void> => {
      latest = manifests;
      const listed = await Promise.all(
        manifests.map(async (manifest) => ({ manifest, boards: await store.loadCardBoards(manifest.id) }))
      );
      if (active && latest === manifests) {
        setProjects(listed);
      }
    };
    store.projectManager.watchProjectListForCollection(DEFAULT_PROJECT_COLLECTION_ID, showProjects).then(
      (subscription) => {
        if (!active) {
          subscription.unsubscribe();
          return;
        }
        unsubscribe = subscription.unsubscribe;
        void showProjects(subscription.initial);
      },
      () => {
        if (!active) {
          return;
        }
        setProjects([]);
        toast.error("Failed to load projects");
      }
    );
    return () => {
      active = false;
      unsubscribe();
    };
  }, [store]);
  return projects;
}
