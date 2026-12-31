import { Plus } from "lucide-react";
import { useSyncExternalStore } from "react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import { newBrainName } from "@/services/project-microbits";

/** The button of the view of all that adds a brain with one micro:bit. `onAdded` hears of the brain's id. */
export function AddBrainButton({ onAdded }: { onAdded: (brainId: string) => void }) {
  const store = useMicrobitSimEnvironment();
  const brains = useSyncExternalStore(store.subscribeToBrains, store.getBrains);
  return (
    <button
      type="button"
      data-testid="add-brain"
      disabled={store.host.projectRecordFailure !== undefined}
      className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full border-2 border-dashed border-band-dash pr-4.5 pl-3.25 text-[0.9375rem] font-semibold transition-colors hover:bg-white/8 disabled:cursor-default disabled:opacity-50"
      onClick={async () => onAdded(await store.addBrain(newBrainName(brains.map(({ name }) => name))))}
    >
      <Plus aria-hidden="true" className="size-5" />
      Add brain
    </button>
  );
}
