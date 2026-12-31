import type { AppEnvironmentHost } from "@wendoo/bridge-app";
import type { BrainDef } from "@wendoo/core/app";
import { LiveBrainEdits } from "@wendoo/ui/brain-editor/live-brain-edits";

type EditsHost = Pick<
  AppEnvironmentHost,
  "env" | "getCachedBrain" | "saveBrainForKey" | "subscribeToDocRevision" | "onProjectSaving" | "onProjectUnloading"
>;

/**
 * The live edits of the brains of the project `host` has open, by brain id: they
 * hold the tiles of the latest compile, what waits is handed over as the project
 * is saved, and everything is forgotten and the assistant stopped as it unloads.
 * `onSaving` is called as each edited brain goes to be stored, once `host` has it
 * cached.
 */
export function createLiveBrainEdits(host: EditsHost, onSaving: () => void): LiveBrainEdits<string> {
  const edits = new LiveBrainEdits<string>({
    sourceOf: (brainId) => host.getCachedBrain(brainId) as BrainDef | undefined,
    tileCatalogs: () => host.env.tileCatalogs(),
    save: (brainId, brain) => {
      const saving = host.saveBrainForKey(brainId, brain);
      onSaving();
      return saving;
    },
  });
  host.subscribeToDocRevision(() => edits.resolveTiles());
  host.onProjectSaving(() => void edits.flush());
  host.onProjectUnloading((reason) => {
    // Edits made since the save began are handed over here.
    if (reason !== "deleted") {
      void edits.flush();
    }
    edits.forgetAll();
  });
  return edits;
}
