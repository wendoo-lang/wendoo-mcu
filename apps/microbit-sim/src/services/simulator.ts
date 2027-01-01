import type { WendooEnvironment } from "@wendoo/core/app";
import type { ErrorValue } from "@wendoo/core/runtime";
import { buildWodalProgramImage, type WodalBuildInput, type WodalBuildResult } from "@wendoo/wodal";
import {
  GestureInjector,
  MicroBit,
  type MicroBitSnapshot,
  type RadioSendRecord,
  WodalMicroBitRuntime,
} from "@wendoo/wodal/targets/microbit-v2";
import type { BoardColor } from "@/components/microbit-board/board-colors";
import { programJsonFromImage } from "./firmware-deploy";
import { SharedMedium } from "./shared-medium";

/** One radio send buffered during a frame: its sender and the transmitted packet. */
interface BufferedSend {
  readonly fromId: string;
  readonly record: RadioSendRecord;
}

/** A classified flash diagnostic, carrying a stable WODAL code verbatim. */
export interface FlashDiagnostic {
  readonly code: string;
  readonly message: string;
}

/** The code of a brain that threw as it ran, and was stopped by it. */
const kBrainThrewCode = "MICROBIT_SIM_BRAIN_THREW";

/**
 * A VM fiber fault raised while a loaded brain was running, tagged with the
 * instance and its brain so it can be routed to that brain's diagnostics. The
 * `err` carries the VM's own error code and message.
 */
export interface InstanceFiberFault {
  /** Id of the instance whose runtime raised the fault. */
  readonly instanceId: string;

  /** Brain the faulting instance runs. */
  readonly brainId: string;

  /** The VM error value, carrying the fault code and message verbatim. */
  readonly err: ErrorValue;
}

/**
 * Per-instance flash outcome: `empty` before any flash, `loaded`, or `failed` with classified
 * diagnostics. A later successful flash turns a failed instance to `loaded`.
 */
export type FlashState =
  | { readonly status: "empty" }
  | { readonly status: "loaded" }
  | { readonly status: "failed"; readonly errors: readonly FlashDiagnostic[] };

/** What building a brain gave, with the program as JSON text where the build succeeded. */
interface BuiltProgram {
  readonly built: WodalBuildResult;
  readonly json: string | undefined;
}

function buildProgram(input: WodalBuildInput): BuiltProgram {
  const built = buildWodalProgramImage(input);
  return { built, json: built.ok ? programJsonFromImage(built.image) : undefined };
}

/** What a {@link SimulatorInstance} is for as long as it exists. */
export interface InstanceIdentity {
  readonly id: string;
  /** The brain it belongs to, also while that brain cannot be built. */
  readonly brainId: string;
  readonly color: BoardColor;
}

/**
 * One simulated microbit instance: its `MicroBit` device, the WODAL runtime bound to that device and
 * the shared Wendoo environment, and its current flash state.
 */
export class SimulatorInstance implements InstanceIdentity {
  readonly id: string;
  readonly brainId: string;
  readonly color: BoardColor;
  readonly microbit: MicroBit;
  readonly runtime: WodalMicroBitRuntime;

  /** Drives this device's accelerometer from a selected gesture; advanced by {@link SimulatorInstance.tick}. */
  readonly gestureInjector: GestureInjector;

  /** Current flash state; `empty` until a program is flashed. */
  flashState: FlashState = { status: "empty" };

  /** The program it runs, as {@link programJsonFromImage} gives it. Undefined unless `flashState` is `loaded`. */
  programJson: string | undefined;

  constructor(
    { id, brainId, color }: InstanceIdentity,
    environment: WendooEnvironment,
    onFiberFault?: (fault: InstanceFiberFault) => void
  ) {
    this.id = id;
    this.brainId = brainId;
    this.color = color;
    this.microbit = new MicroBit();
    this.runtime = new WodalMicroBitRuntime({
      environment,
      microbit: this.microbit,
      ...(onFiberFault
        ? {
            vmEvents: {
              onFiberFault: ({ err }) => onFiberFault({ instanceId: this.id, brainId: this.brainId, err }),
            },
          }
        : {}),
    });
    this.gestureInjector = new GestureInjector(this.microbit.accelerometer);
  }

  /** Advances this instance by elapsed simulated time. Feeds any selected gesture, then runs the loaded brain. */
  tick(elapsedMs: number): void {
    this.gestureInjector.advance(elapsedMs);
    this.runtime.tick(elapsedMs);
  }

  /** Current device snapshot for rendering. */
  snapshot(): MicroBitSnapshot {
    return this.runtime.snapshot();
  }
}

/**
 * App-owned model of the simulated microbit fleet: the instance list, the shared medium each
 * instance registers into, and the tick driver that advances them. Construct against the shared
 * Wendoo environment. Exposes the store subscribe/snapshot pattern for React consumers - the
 * instance list and a per-frame counter.
 */
export class MicrobitSimulator {
  private readonly environment: WendooEnvironment;
  private readonly medium = new SharedMedium();
  private readonly outbox: BufferedSend[] = [];
  private instances_: readonly SimulatorInstance[] = [];
  private readonly instanceListeners = new Set<() => void>();
  private readonly frameListeners = new Set<() => void>();
  private readonly fiberFaultListeners = new Set<(fault: InstanceFiberFault) => void>();
  private frame_ = 0;
  private rafHandle: number | undefined;
  private lastFrameMs: number | undefined;

  constructor(environment: WendooEnvironment) {
    this.environment = environment;
  }

  /** The shared simulated medium instances register into. */
  sharedMedium(): SharedMedium {
    return this.medium;
  }

  /**
   * Creates an unloaded instance of the brain `brainId`, registers it into the medium, and returns
   * it. It stands after the others of its brain, or last when it is the first.
   */
  addInstance(brainId: string, color: BoardColor): SimulatorInstance {
    const instance = this.createInstance({ id: crypto.randomUUID(), brainId, color });
    const others = this.instances_;
    const lastOfBrain = others.map((other) => other.brainId).lastIndexOf(brainId);
    const place = lastOfBrain < 0 ? others.length : lastOfBrain + 1;
    this.instances_ = [...others.slice(0, place), instance, ...others.slice(place)];
    this.notifyInstances();
    return instance;
  }

  /** Destroys an instance, unregistering it from the medium. */
  removeInstance(id: string): void {
    if (!this.instances_.some((instance) => instance.id === id)) {
      return;
    }
    this.medium.unregister(id);
    this.instances_ = this.instances_.filter((instance) => instance.id !== id);
    this.notifyInstances();
  }

  /**
   * Makes the fleet exactly the given instances, in order, and returns them. An existing instance
   * that is one of them runs on; the others are removed, and the new ones are unloaded.
   */
  setInstances(identities: readonly InstanceIdentity[]): readonly SimulatorInstance[] {
    const kept = identities.map((identity) =>
      this.instances_.find(
        ({ id, brainId, color }) => id === identity.id && brainId === identity.brainId && color === identity.color
      )
    );
    for (const instance of this.instances_) {
      if (!kept.includes(instance)) {
        this.medium.unregister(instance.id);
      }
    }
    this.instances_ = identities.map((identity, i) => kept[i] ?? this.createInstance(identity));
    this.notifyInstances();
    return this.instances_;
  }

  /** Builds and loads `input` onto the target instance, which starts anew, and records the resulting flash state. */
  flash(instanceId: string, input: WodalBuildInput): void {
    const instance = this.instances_.find((candidate) => candidate.id === instanceId);
    if (instance) {
      this.load(instance, buildProgram(input));
    }
  }

  /**
   * Builds `input` and loads it onto every instance of `brainId` that does not run
   * the same program already. Those that do run on. Calls `onChange` before the first
   * is loaded, if any is.
   */
  reflash(brainId: string, input: WodalBuildInput, onChange?: () => void): void {
    const program = buildProgram(input);
    let isChanging = false;
    for (const instance of this.instances_) {
      const runsIt = program.json !== undefined && instance.programJson === program.json;
      if (instance.brainId === brainId && !runsIt) {
        if (!isChanging) {
          isChanging = true;
          onChange?.();
        }
        this.load(instance, program);
      }
    }
  }

  /** Loads what a build gave onto `instance`, or stops it where the build failed, and records the flash state. */
  private load(instance: SimulatorInstance, { built, json }: BuiltProgram): void {
    instance.programJson = undefined;
    if (!built.ok) {
      // A failed build must not leave the previous program running: unload the
      // runtime so the device visibly goes dark.
      instance.runtime.unload();
      this.applyFlashState(instance, {
        status: "failed",
        errors: built.errors.map((error) => ({ code: error.code, message: error.message })),
      });
      return;
    }
    const loaded = instance.runtime.loadWodalProgramImage(built.image);
    if (loaded.ok) {
      instance.programJson = json;
      this.applyFlashState(instance, { status: "loaded" });
      return;
    }
    instance.runtime.unload();
    this.applyFlashState(instance, {
      status: "failed",
      errors: loaded.errors.map((error) => ({ code: error.code, message: error.message })),
    });
  }

  /**
   * The distinct build/link/load failures currently held by the instances of `brainId`,
   * verbatim. Deduplicated by code and message so several failed instances of the same brain
   * contribute each distinct failure once. Empty when none of them is in a failed state.
   */
  flashDiagnosticsForBrain(brainId: string): readonly FlashDiagnostic[] {
    const seen = new Set<string>();
    const out: FlashDiagnostic[] = [];
    for (const instance of this.instances_) {
      if (instance.brainId !== brainId || instance.flashState.status !== "failed") {
        continue;
      }
      for (const error of instance.flashState.errors) {
        const key = `${error.code}::${error.message}`;
        if (seen.has(key)) {
          continue;
        }
        seen.add(key);
        out.push(error);
      }
    }
    return out;
  }

  /**
   * Advances every instance by elapsed simulated time, then delivers the radio
   * packets they sent this frame into the other same-group instances' rings.
   * Unloaded instances no-op. Delivery happens at the frame boundary, so a
   * recipient reads a packet on its next think, and same-frame sends are
   * delivered in a fixed sender-id order independent of instance tick order.
   * An instance whose brain throws is stopped, as by a failed flash, and the others run on.
   */
  tick(elapsedMs: number): void {
    for (const instance of this.instances_) {
      try {
        instance.tick(elapsedMs);
      } catch (cause) {
        instance.programJson = undefined;
        this.applyFlashState(instance, {
          status: "failed",
          errors: [{ code: kBrainThrewCode, message: cause instanceof Error ? cause.message : String(cause) }],
        });
      }
    }
    this.deliverOutbox();
    this.frame_++;
    this.notifyFrame();
  }

  /** Starts the render-loop tick driver. Browser only; a no-op if already running. */
  start(): void {
    if (this.rafHandle !== undefined) {
      return;
    }
    const onFrame = (nowMs: number): void => {
      const previous = this.lastFrameMs ?? nowMs;
      this.lastFrameMs = nowMs;
      this.tick(nowMs - previous);
      this.rafHandle = requestAnimationFrame(onFrame);
    };
    this.rafHandle = requestAnimationFrame(onFrame);
  }

  /** Stops the render-loop tick driver. */
  stop(): void {
    if (this.rafHandle === undefined) {
      return;
    }
    cancelAnimationFrame(this.rafHandle);
    this.rafHandle = undefined;
    this.lastFrameMs = undefined;
  }

  /** Subscribes to instance-list changes (add/remove) for `useSyncExternalStore`. */
  subscribeToInstances = (listener: () => void): (() => void) => {
    this.instanceListeners.add(listener);
    return () => {
      this.instanceListeners.delete(listener);
    };
  };

  /** Snapshot of the instance list for `useSyncExternalStore`. */
  getInstances = (): readonly SimulatorInstance[] => {
    return this.instances_;
  };

  /** Subscribes to per-frame ticks for re-rendering device snapshots. */
  subscribeToFrame = (listener: () => void): (() => void) => {
    this.frameListeners.add(listener);
    return () => {
      this.frameListeners.delete(listener);
    };
  };

  /** Monotonic frame counter; a stable `useSyncExternalStore` snapshot that changes each tick. */
  getFrame = (): number => {
    return this.frame_;
  };

  /** Subscribes to VM fiber faults raised by any instance's runtime. Returns an unsubscribe function. */
  subscribeToFiberFaults(listener: (fault: InstanceFiberFault) => void): () => void {
    this.fiberFaultListeners.add(listener);
    return () => {
      this.fiberFaultListeners.delete(listener);
    };
  }

  /**
   * Creates an instance registered into the medium, whose runtime's fiber faults go to this
   * simulator's fault listeners.
   */
  private createInstance(identity: InstanceIdentity): SimulatorInstance {
    const instance = new SimulatorInstance(identity, this.environment, (fault) => this.emitFiberFault(fault));
    this.registerInstance(instance);
    return instance;
  }

  private emitFiberFault(fault: InstanceFiberFault): void {
    for (const listener of this.fiberFaultListeners) {
      listener(fault);
    }
  }

  /**
   * Registers an instance's radio endpoint into the medium and routes its sends
   * into the per-frame outbox.
   */
  private registerInstance(instance: SimulatorInstance): void {
    this.medium.register(instance.id, instance.microbit.radio);
    instance.microbit.radio.setSendListener((record) => {
      this.outbox.push({ fromId: instance.id, record });
    });
  }

  /**
   * Delivers this frame's buffered sends, in a fixed order independent of the
   * order instances were ticked: a stable sort by sender id, preserving each
   * sender's own send order. The per-recipient ring depth and overflow apply.
   */
  private deliverOutbox(): void {
    if (this.outbox.length === 0) {
      return;
    }
    this.outbox.sort((a, b) => (a.fromId < b.fromId ? -1 : a.fromId > b.fromId ? 1 : 0));
    for (const { fromId, record } of this.outbox) {
      this.medium.transmit(fromId, record.group, record);
    }
    this.outbox.length = 0;
  }

  private applyFlashState(instance: SimulatorInstance, state: FlashState): void {
    instance.flashState = state;
    // New array reference so the instance-list snapshot changes for useSyncExternalStore.
    this.instances_ = [...this.instances_];
    this.notifyInstances();
  }

  private notifyInstances(): void {
    for (const listener of this.instanceListeners) {
      listener();
    }
  }

  private notifyFrame(): void {
    for (const listener of this.frameListeners) {
      listener();
    }
  }
}
