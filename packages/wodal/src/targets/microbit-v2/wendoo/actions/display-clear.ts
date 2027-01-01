import {
  bag,
  type CreateHostActuatorOptions,
  type ExecutionContext,
  isCurrentRuleNew,
  mkCallDef,
  type Value,
  VOID_VALUE,
} from "@wendoo/core/app";
import { getMicroBitContextDevice } from "../context";
import { MicroBitV2HostActions } from "../tile-ids";

const callDef = mkCallDef(bag());

function execDisplayClear(ctx: ExecutionContext): Value {
  const microbit = getMicroBitContextDevice(ctx);
  if (!microbit) {
    return VOID_VALUE;
  }
  if (isCurrentRuleNew(ctx) || !microbit.display.isBusy()) {
    microbit.display.clear();
  }
  return VOID_VALUE;
}

/**
 * Host actuator: blank the 5x5 display. From a rule that is new in this think it
 * cancels a held display lease; from any other rule it does nothing while one is
 * held.
 */
export default {
  ...MicroBitV2HostActions.DisplayClear,
  callDef,
  fn: { exec: execDisplayClear },
  isAsync: false,
  metadata: { label: "clear display" },
} satisfies CreateHostActuatorOptions;
