import { toast } from "@wendoo/ui";
import { useEffect } from "react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";

/** Tell the person when the open project closes because it was deleted in another tab. Use it once. */
export function useProjectNotices(): void {
  const store = useMicrobitSimEnvironment();
  useEffect(
    () =>
      store.onProjectUnloading((reason) => {
        if (reason === "deleted") {
          toast.info("Your project was deleted in another tab", { description: store.activeProjectManifest?.name });
        }
      }),
    [store]
  );
}
