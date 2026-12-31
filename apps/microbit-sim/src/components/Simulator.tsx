import { Button } from "@wendoo/ui";
import { Plus } from "lucide-react";
import { useId, useSyncExternalStore } from "react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import { microbitLabel } from "@/services/project-microbits";
import { InstanceCard } from "./InstanceCard";

/** The simulated micro:bit fleet: for each brain an add control and a grid of its instances. */
export function Simulator({ onEditMicrobit }: { onEditMicrobit: (instanceId: string) => void }) {
  const store = useMicrobitSimEnvironment();
  const brains = useSyncExternalStore(store.subscribeToBrains, store.getBrains);
  const instances = useSyncExternalStore(store.simulator.subscribeToInstances, store.simulator.getInstances);
  const headingId = useId();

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
                  onEdit={() => onEditMicrobit(instance.id)}
                />
              ))}
            </div>
          </div>
        );
      })}
    </section>
  );
}
