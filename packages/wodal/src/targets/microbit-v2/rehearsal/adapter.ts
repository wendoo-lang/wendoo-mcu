import type { TargetAdapter } from "@wendoo/assistant-bridge";
import type { RehearsalWorld, WorldDriver, WorldStaging } from "@wendoo/assistant-bridge/kit";
import { createRehearsalAdapter } from "@wendoo/assistant-bridge/kit";
import type { NumberPrecision } from "@wendoo/core/runtime";
import { getWodalDeviceProfile, WodalDeviceProfileId } from "../../../wendoo/device-profile";
import { microBitV2TargetFacts } from "../target-facts";
import { createDeviceWorld, PERCEPT_KINDS, STATE_CHANNELS } from "./world";

/** The device profile this adapter authors for and rehearses against. */
const PROFILE = getWodalDeviceProfile(WodalDeviceProfileId.MICROBIT_V2);

/** The one population role a scenario may put under study: the device itself. */
const DEVICE_SUBJECT = "device";

/**
 * The device world driver: one device, running the brain under study at a fixed
 * timestep, with the scenario's percepts injected through the device's own
 * host-input seams.
 */
const driver: WorldDriver = {
  modules: microBitV2TargetFacts.modules,
  subjects: () => [DEVICE_SUBJECT],
  inputKinds: () => PERCEPT_KINDS,
  stateChannels: () => STATE_CHANNELS,
  precision: (): NumberPrecision => PROFILE.numberPrecision,
  stage: (staging: WorldStaging): Promise<RehearsalWorld> => Promise.resolve(createDeviceWorld(staging)),
};

/**
 * This target's adapter: installs the device's tiles for authoring, and
 * rehearses a brain by running it headlessly on one simulated device at the
 * device profile's numeric precision.
 *
 * @param targetIdentity Wendoo identity the adapter reports, as the
 * `identity` the target package distributing this device declares.
 */
export function createTargetAdapter(targetIdentity: string): TargetAdapter {
  return createRehearsalAdapter({
    targetIdentity,
    manifest: microBitV2TargetFacts.manifest(),
    tileDocs: microBitV2TargetFacts.tileDocs,
    driver,
  });
}
