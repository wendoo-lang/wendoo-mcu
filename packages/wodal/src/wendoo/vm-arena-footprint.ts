/**
 * Lower-bound estimate of the micro:bit v2 firmware VM arena a brain needs to
 * load and start, and the device startup fit check built on it. The estimate counts only
 * allocations the C++ firmware is certain to make before the brain's first
 * think: the decoded program image (cpp/core/codec/program-reader.cpp), the
 * brain-lifetime tables `BrainRuntime::startup` binds, and one resting fiber
 * per root rule of the first page. It never counts alignment padding, pools
 * whose decoded size can exceed their source count, or anything allocated
 * while the brain runs, so a brain the check rejects cannot finish starting on
 * the device.
 *
 * The byte sizes mirror the firmware's decoded struct layouts. The host test
 * cpp/test/vm-arena-footprint.test.cpp checks the estimate never exceeds what
 * the C++ runtime allocates, and the firmware build asserts the resting-fiber
 * cost.
 */

import { type LinkedBrainProgram, Op } from "@wendoo/core/runtime";
import { getWodalDeviceProfile } from "./device-profile";
import type { FirmwareMetadata } from "./firmware-metadata";
import type { WodalProgramImage } from "./program-image";

/** Decoded `StringRef` bytes per constant-pool string. */
const STRING_REF_BYTES = 8;
/** Decoded bytes per constant-pool number (f32 profile). */
const NUMBER_BYTES = 4;
/** Decoded `ConstValue` bytes per top-level constant-pool value. */
const CONST_VALUE_BYTES = 20;
/** Decoded `FunctionBytecode` bytes per function. */
const FUNCTION_BYTES = 20;
/** Decoded `Instr` bytes per instruction. */
const INSTR_BYTES = 16;
/** Decoded bytes per variable: its name index plus its starting-value index. */
const VARIABLE_ENTRY_BYTES = 8;
/** Decoded `BytecodeAction` bytes per bytecode action. */
const ACTION_BYTES = 16;
/** Decoded bytes per rule function id. */
const RULE_FUNC_ID_BYTES = 4;
/** Decoded `RuleAncestor` bytes per rule-ancestor edge. */
const RULE_ANCESTOR_BYTES = 8;
/** Decoded `SystemRegistration` bytes per System. */
const SYSTEM_BYTES = 16;
/** Decoded `PageMetadata` bytes per page. */
const PAGE_BYTES = 24;
/** Decoded bytes per page root-rule function id. */
const ROOT_RULE_ID_BYTES = 4;
/** Decoded `ActionCallSite` bytes per page action call site. */
const CALL_SITE_BYTES = 12;

/** Runtime `Value` bytes. */
const VALUE_BYTES = 12;
/** Startup bytes per call-site id: its host-state value plus its presence and allocation flags. */
const CALL_SITE_STATE_BYTES = VALUE_BYTES + 1 + 1;
/** Startup bytes per function: its rule firing state, watcher slot, abandonment mark, and two newness entries. */
const RULE_RECORD_BYTES = 1 + 4 + 1 + 1 + 4;
/** Startup `RuleFiber` bytes per root rule of the page with the most root rules. */
const RULE_FIBER_BYTES = 8;
/** Arena bytes a freshly spawned fiber takes on the device (mirror of `kRestingFiberArenaBytes`). */
const RESTING_FIBER_ARENA_BYTES = 492;

/** Lower-bound arena use of loading and starting a brain on the micro:bit v2 firmware. */
export interface VmArenaLoadFootprint {
  /** Bytes of the decoded program image. */
  imageBytes: number;
  /** Bytes of the brain-lifetime tables startup binds. */
  startupTableBytes: number;
  /** Root rules of the first page; startup spawns one fiber for each. */
  rootFibers: number;
  /** Total bytes: image, startup tables, and the root fibers at their device resting cost. */
  totalBytes: number;
}

/** Startup-fit error code: the brain's certain load-time arena use exceeds the firmware's VM arena. */
export const DEVICE_STARTUP_ARENA_EXCEEDED = "device-startup-arena-exceeded";

/** Startup-fit error code: the first page has more root rules than the device can run as fibers at once. */
export const DEVICE_STARTUP_FIBER_CAP_EXCEEDED = "device-startup-fiber-cap-exceeded";

/** The brain cannot finish loading and starting in the firmware's VM arena. */
export interface DeviceStartupArenaError {
  code: typeof DEVICE_STARTUP_ARENA_EXCEEDED;
  /** Lower bound on the arena bytes the brain needs to load and start. */
  requiredBytes: number;
  /** The firmware's VM arena size in bytes. */
  arenaBytes: number;
}

/** The brain's first page spawns more root-rule fibers at startup than the device's fiber cap. */
export interface DeviceStartupFiberCapError {
  code: typeof DEVICE_STARTUP_FIBER_CAP_EXCEEDED;
  /** Root rules of the first page, each spawned as a fiber at startup. */
  rootFibers: number;
  /** The device profile's maximum number of live fibers. */
  maxFibers: number;
}

/** Why a brain cannot start on the device. */
export type DeviceStartupFitError = DeviceStartupArenaError | DeviceStartupFiberCapError;

/** Result of {@link checkDeviceStartupFit}. */
export type DeviceStartupFitResult = { ok: true } | { ok: false; error: DeviceStartupFitError };

/**
 * Computes a lower bound on the VM arena bytes `program` takes to load and start
 * on the micro:bit v2 firmware. See the module documentation for what it
 * counts.
 */
export function vmArenaLoadFootprint(program: LinkedBrainProgram): VmArenaLoadFootprint {
  const body = program.program;

  let instructionCount = 0;
  let callSiteSlotStride = 0;
  body.functions.forEach((fn) => {
    instructionCount += fn.code.size();
    fn.code.forEach((ins) => {
      if (ins.op === Op.LOAD_CALLSITE_VAR || ins.op === Op.STORE_CALLSITE_VAR) {
        callSiteSlotStride = Math.max(callSiteSlotStride, (ins.a ?? 0) + 1);
      }
    });
  });

  let rootRuleIdCount = 0;
  let callSiteEntryCount = 0;
  let callSiteIdCount = 0;
  let maxRootRules = 0;
  program.pages.forEach((page) => {
    const roots = page.rootRuleFuncIds.size();
    rootRuleIdCount += roots;
    maxRootRules = Math.max(maxRootRules, roots);
    callSiteEntryCount += page.actionCallSites.size();
    page.actionCallSites.forEach((site) => {
      callSiteIdCount = Math.max(callSiteIdCount, site.callSiteId + 1);
    });
  });

  let systemSlotCount = 0;
  body.systems?.forEach((system) => {
    systemSlotCount = Math.max(systemSlotCount, system.storeSlot + 1);
  });

  const functionCount = body.functions.size();
  const variableCount = body.variableNames.size();
  const imageBytes =
    body.constantPools.strings.size() * STRING_REF_BYTES +
    body.constantPools.numbers.size() * NUMBER_BYTES +
    body.constantPools.values.size() * CONST_VALUE_BYTES +
    functionCount * FUNCTION_BYTES +
    instructionCount * INSTR_BYTES +
    variableCount * VARIABLE_ENTRY_BYTES +
    (body.actions?.size() ?? 0) * ACTION_BYTES +
    (body.ruleFuncIds?.size() ?? 0) * RULE_FUNC_ID_BYTES +
    (body.ruleAncestors?.size() ?? 0) * RULE_ANCESTOR_BYTES +
    (body.systems?.size() ?? 0) * SYSTEM_BYTES +
    program.pages.size() * PAGE_BYTES +
    rootRuleIdCount * ROOT_RULE_ID_BYTES +
    callSiteEntryCount * CALL_SITE_BYTES;

  const startupTableBytes =
    variableCount * VALUE_BYTES +
    callSiteIdCount * CALL_SITE_STATE_BYTES +
    callSiteIdCount * callSiteSlotStride * VALUE_BYTES +
    systemSlotCount * VALUE_BYTES +
    functionCount * RULE_RECORD_BYTES +
    maxRootRules * RULE_FIBER_BYTES;

  const rootFibers = program.pages.size() > 0 ? program.pages.get(0).rootRuleFuncIds.size() : 0;

  return {
    imageBytes,
    startupTableBytes,
    rootFibers,
    totalBytes: imageBytes + startupTableBytes + rootFibers * RESTING_FIBER_ARENA_BYTES,
  };
}

/**
 * Checks whether `image`'s brain can finish starting on the firmware described by
 * `metadata`, under `image`'s device profile. Fails with
 * {@link DEVICE_STARTUP_FIBER_CAP_EXCEEDED} when the first page has more root
 * rules than the profile's `maxFibers`, and otherwise with
 * {@link DEVICE_STARTUP_ARENA_EXCEEDED} when the {@link vmArenaLoadFootprint}
 * lower bound exceeds the metadata's arena size. The arena check is skipped when
 * the metadata does not report an arena size.
 */
export function checkDeviceStartupFit(
  image: WodalProgramImage<LinkedBrainProgram>,
  metadata: FirmwareMetadata
): DeviceStartupFitResult {
  const footprint = vmArenaLoadFootprint(image.program);
  const maxFibers = getWodalDeviceProfile(image.profileId).maxFibers;
  if (footprint.rootFibers > maxFibers) {
    return {
      ok: false,
      error: { code: DEVICE_STARTUP_FIBER_CAP_EXCEEDED, rootFibers: footprint.rootFibers, maxFibers },
    };
  }
  const arenaBytes = metadata.vmArenaBytes;
  if (arenaBytes === undefined || footprint.totalBytes <= arenaBytes) {
    return { ok: true };
  }
  return {
    ok: false,
    error: { code: DEVICE_STARTUP_ARENA_EXCEEDED, requiredBytes: footprint.totalBytes, arenaBytes },
  };
}
