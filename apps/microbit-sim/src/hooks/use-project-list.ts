import { DEFAULT_PROJECT_COLLECTION_ID, type ProjectManifest } from "@wendoo/app-host";
import { toast } from "@wendoo/ui";
import { useEffect, useState } from "react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";

/**
 * The stored projects, followed as this tab and others change them; undefined
 * until they have loaded. When they cannot be read the list is empty and the
 * person is told.
 */
export function useProjectList(): readonly ProjectManifest[] | undefined {
  const store = useMicrobitSimEnvironment();
  const [projects, setProjects] = useState<readonly ProjectManifest[]>();
  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};
    store.projectManager.watchProjectListForCollection(DEFAULT_PROJECT_COLLECTION_ID, setProjects).then(
      (subscription) => {
        if (!active) {
          subscription.unsubscribe();
          return;
        }
        unsubscribe = subscription.unsubscribe;
        setProjects(subscription.initial);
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
