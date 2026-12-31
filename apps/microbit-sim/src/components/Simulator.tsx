import { Button } from "@wendoo/ui";
import { Plus } from "lucide-react";
import { useEffect, useId, useSyncExternalStore } from "react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import { microbitLabel } from "@/services/project-microbits";
import { InstanceCard } from "./InstanceCard";

/** The simulated micro:bit fleet: for each brain an add control and a grid of its instances. */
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
      <h2 id={headingId} className="text-base font-bold">
        Simulators
      </h2>
      {brains.map((brain) => {
        const ofBrain = instances.filter((instance) => instance.brainId === brain.id);
        return (
          <div key={brain.id} data-testid="brain-microbits" data-brain-name={brain.name} className="mt-4">
            <div className="flex flex-wrap items-center gap-3">
              <h3 className="min-w-0 wrap-break-word text-sm font-semibold">{brain.name}</h3>
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-testid="add-microbit-button"
                aria-label={`Add micro:bit to ${brain.name}`}
                onClick={() => void store.addMicrobit(brain.id)}
              >
                <Plus />
                Add micro:bit
              </Button>
            </div>
            <div className="mt-3 flex flex-wrap gap-4">
              {ofBrain.map((instance) => (
                <InstanceCard
                  key={instance.id}
                  instance={instance}
                  label={microbitLabel(instance, instances, brain.name)}
                  isOnlyOfBrain={ofBrain.length === 1}
                />
              ))}
            </div>
          </div>
        );
      })}
    </section>
  );
}
