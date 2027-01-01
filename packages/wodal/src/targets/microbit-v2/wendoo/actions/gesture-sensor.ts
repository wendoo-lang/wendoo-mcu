import {
  bag,
  CoreTypeIds,
  type CreateHostSensorOptions,
  choice,
  clearCallSiteState,
  type ExecutionContext,
  FALSE_VALUE,
  getCallSiteState,
  getSlotId,
  isNilValue,
  mkCallDef,
  optional,
  type ReadonlyList,
  setCallSiteState,
  TRUE_VALUE,
  type Value,
} from "@wendoo/core/app";
import { AccelerometerGesture } from "../../../../core/accelerometer";
import { getMicroBitContextDevice } from "../context";
import { Modifier } from "../modifiers";
import { GestureCapabilityBitSet, MicroBitV2HostActions } from "../tile-ids";

const callDef = mkCallDef(
  bag(
    optional(
      choice(
        Modifier.shake,
        Modifier.tiltUp,
        Modifier.tiltDown,
        Modifier.tiltLeft,
        Modifier.tiltRight,
        Modifier.faceUp,
        Modifier.faceDown,
        Modifier.freefall
      )
    )
  )
);

const kShakeSlotId = getSlotId(callDef, Modifier.shake);
const kTiltUpSlotId = getSlotId(callDef, Modifier.tiltUp);
const kTiltDownSlotId = getSlotId(callDef, Modifier.tiltDown);
const kTiltLeftSlotId = getSlotId(callDef, Modifier.tiltLeft);
const kTiltRightSlotId = getSlotId(callDef, Modifier.tiltRight);
const kFaceUpSlotId = getSlotId(callDef, Modifier.faceUp);
const kFaceDownSlotId = getSlotId(callDef, Modifier.faceDown);
const kFreefallSlotId = getSlotId(callDef, Modifier.freefall);

function hasArg(args: ReadonlyList<Value>, slotId: number): boolean {
  const value = args.at(slotId);
  return value !== undefined && !isNilValue(value);
}

/** The gesture code the present modifier matches; an absent modifier matches shake. */
function selectGestureCode(args: ReadonlyList<Value>): AccelerometerGesture {
  if (hasArg(args, kShakeSlotId)) return AccelerometerGesture.Shake;
  if (hasArg(args, kTiltUpSlotId)) return AccelerometerGesture.TiltUp;
  if (hasArg(args, kTiltDownSlotId)) return AccelerometerGesture.TiltDown;
  if (hasArg(args, kTiltLeftSlotId)) return AccelerometerGesture.TiltLeft;
  if (hasArg(args, kTiltRightSlotId)) return AccelerometerGesture.TiltRight;
  if (hasArg(args, kFaceUpSlotId)) return AccelerometerGesture.FaceUp;
  if (hasArg(args, kFaceDownSlotId)) return AccelerometerGesture.FaceDown;
  if (hasArg(args, kFreefallSlotId)) return AccelerometerGesture.Freefall;
  return AccelerometerGesture.Shake;
}

/** Whether `gesture` is something that happens, such as a shake, and not a posture the device stays in. */
function isMomentary(gesture: AccelerometerGesture): boolean {
  return gesture === AccelerometerGesture.Shake || gesture === AccelerometerGesture.Freefall;
}

function exec(ctx: ExecutionContext, args: ReadonlyList<Value>): Value {
  const microbit = getMicroBitContextDevice(ctx);
  if (!microbit) {
    return FALSE_VALUE;
  }
  const gesture = selectGestureCode(args);
  const isRecognized = microbit.accelerometer.getGesture() === gesture;
  if (!isMomentary(gesture)) {
    return isRecognized ? TRUE_VALUE : FALSE_VALUE;
  }
  // No state yet: the first evaluation after a page enter, where a gesture already under way does not count.
  const wasRecognized = getCallSiteState<boolean>(ctx) ?? isRecognized;
  setCallSiteState(ctx, isRecognized);
  return isRecognized && !wasRecognized ? TRUE_VALUE : FALSE_VALUE;
}

/**
 * Host sensor: an accelerometer gesture, polled each tick and selected by the
 * tile's optional modifier (default `shake`). The postures (the four tilts and
 * the two faces) are true on every tick the device is in them. Shake and
 * freefall are true only on the tick they begin; one already under way at the
 * first evaluation after a page enter does not count. Per-call-site state holds
 * whether the gesture was recognized at the last evaluation and is cleared on
 * page enter.
 */
export const gestureSensor: CreateHostSensorOptions = {
  ...MicroBitV2HostActions.Gesture,
  callDef,
  fn: { onPageEntered: clearCallSiteState, exec },
  isAsync: false,
  outputType: CoreTypeIds.Boolean,
  metadata: { label: "gesture" },
  capabilities: GestureCapabilityBitSet,
};
