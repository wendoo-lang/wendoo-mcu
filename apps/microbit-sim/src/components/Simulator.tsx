import { Button } from "@wendoo/ui";
import { Plus } from "lucide-react";
import { useEffect, useId, useSyncExternalStore } from "react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import { InstanceCard } from "./InstanceCard";

/** The simulated micro:bit fleet: an add control and an instance grid. */
export function Simulator() {
  const store = useMicrobitSimEnvironment();
  const brains = useSyncExternalStore(store.subscribeToBrains, store.getBrains);
  const instances = useSyncExternalStore(store.simulator.subscribeToInstances, store.simulator.getInstances);
  const projectId = useSyncExternalStore(store.subscribeToActiveProject, () => store.activeProjectManifest?.id);
  const headingId = useId();

  // The store stops the simulator as a project unloads, so each project starts it again.
  useEffect(() => {
    void projectId;
    store.simulator.start();
    return () => store.simulator.stop();
  }, [store, projectId]);

  // Browsers block the Web Audio API until a user gesture; unlock sim audio on the first interaction.
  useEffect(() => {
    const unlock = () => store.unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [store]);

  return (
    <section aria-labelledby={headingId}>
      <div className="flex flex-wrap items-center gap-3">
        <h2 id={headingId} className="text-base font-bold">
          Simulators
        </h2>
        <Button
          type="button"
          variant="outline"
          size="sm"
          data-testid="add-microbit-button"
          onClick={() => store.simulator.addInstance()}
        >
          <Plus />
          Add micro:bit
        </Button>
      </div>

      <div className="mt-4 flex flex-wrap gap-4">
        {instances.map((instance, index) => (
          <InstanceCard key={instance.id} instance={instance} label={`micro:bit ${index + 1}`} brains={brains} />
        ))}
      </div>
    </section>
  );
}
