import { brainHasCapability, type IBrainDef } from "@wendoo/core/app";
import { MicroBitV2CapabilityBits } from "@wendoo/wodal/targets/microbit-v2";

/** Which controls the micro:bits of a brain have on their boards: one for each sensor that a page of the brain uses. */
export interface BoardControls {
  readonly motion: boolean;
  readonly lightLevel: boolean;
  readonly temperature: boolean;
}

const kNoControls: BoardControls = { motion: false, lightLevel: false, temperature: false };

/** Collaborators the {@link BoardControlsByBrain} reads and drives. */
export interface BoardControlsDeps {
  /** The brain `brainId` as it is now, or undefined when it is not loaded. */
  getBrainDef(brainId: string): IBrainDef | undefined;
  /** Whether the brain has an error, such as a tile whose code does not compile. */
  brainHasErrors(brainId: string): boolean;
  /** The brain's micro:bits had the control for motion, and have it no longer. */
  onMotionGone(brainId: string): void;
}

/**
 * Keeps which controls the micro:bits of each brain have, from the capability
 * bits of the brain's tiles as they were at the last {@link update}. A brain
 * with an error keeps the controls it had, since a tile whose code does not
 * compile cannot tell which sensors it uses.
 */
export class BoardControlsByBrain {
  private readonly deps: BoardControlsDeps;
  private controls: ReadonlyMap<string, BoardControls> = new Map();
  private readonly listeners = new Set<() => void>();

  constructor(deps: BoardControlsDeps) {
    this.deps = deps;
  }

  /** The controls of the brain `brainId`, the same object until they change. */
  of(brainId: string): BoardControls {
    return this.controls.get(brainId) ?? kNoControls;
  }

  /** Subscribes to changes of any brain's controls. Returns an unsubscribe function. */
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Asks each brain of the project anew. Call it when their tiles change. Forgets brains that are not in `brainIds`. */
  update(brainIds: readonly string[]): void {
    const before = this.controls;
    this.controls = new Map(brainIds.map((brainId) => [brainId, this.ask(brainId)]));
    const changed = brainIds.filter((brainId) => this.of(brainId) !== (before.get(brainId) ?? kNoControls));
    for (const brainId of changed) {
      if (before.get(brainId)?.motion && !this.of(brainId).motion) {
        this.deps.onMotionGone(brainId);
      }
    }
    if (changed.length > 0) {
      for (const listener of this.listeners) {
        listener();
      }
    }
  }

  private ask(brainId: string): BoardControls {
    const had = this.of(brainId);
    const brain = this.deps.getBrainDef(brainId);
    const keepsHad = !brain || this.deps.brainHasErrors(brainId);
    const uses = (bit: number, hadIt: boolean) =>
      (brain !== undefined && brainHasCapability(brain, bit)) || (keepsHad && hadIt);
    const now = {
      motion: uses(MicroBitV2CapabilityBits.Motion, had.motion),
      lightLevel: uses(MicroBitV2CapabilityBits.LightLevel, had.lightLevel),
      temperature: uses(MicroBitV2CapabilityBits.Temperature, had.temperature),
    };
    const isSame =
      now.motion === had.motion && now.lightLevel === had.lightLevel && now.temperature === had.temperature;
    return isSame ? had : now;
  }
}
