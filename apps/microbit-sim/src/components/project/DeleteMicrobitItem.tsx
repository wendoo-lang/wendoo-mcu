import { DropdownMenuItem } from "@wendoo/ui";
import { Trash2 } from "lucide-react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import type { SimulatorInstance } from "@/services/simulator";
import { kMenuDestructiveItemClasses } from "../menu-classes";

interface DeleteMicrobitItemProps {
  instance: SimulatorInstance;
  /** Whether its brain has no other micro:bit, which keeps it from being deleted. */
  isOnlyOfBrain: boolean;
  onDeleted?: () => void;
}

/** The entry of a menu that deletes a micro:bit. */
export function DeleteMicrobitItem({ instance, isOnlyOfBrain, onDeleted }: DeleteMicrobitItemProps) {
  const store = useMicrobitSimEnvironment();
  return (
    <DropdownMenuItem
      data-testid="delete-microbit"
      disabled={isOnlyOfBrain}
      className={kMenuDestructiveItemClasses}
      onClick={() => void store.removeMicrobit(instance.id).then(onDeleted)}
    >
      <Trash2 aria-hidden="true" />
      Delete this micro:bit
    </DropdownMenuItem>
  );
}
