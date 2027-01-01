#pragma once

#include <cstdint>

#include "codal/accelerometer-gesture.h"
#include "codal/device-port.h"
#include "core/platform/span.h"
#include "core/runtime/execution-context.h"
#include "core/runtime/value.h"
#include "targets/microbit-v2/abi/host-binding-conversions.h"

namespace wendoo
{

/**
 * Positional arg slots of the gesture sensor, in the flattened call-definition
 * order of the wodal action source (bag(optional(choice(shake, tilt-up,
 * tilt-down, tilt-left, tilt-right, face-up, face-down, freefall)))). At most one
 * slot is present; an absent modifier selects shake.
 */
inline constexpr uint32_t kGestureShakeArgSlot = 0;
inline constexpr uint32_t kGestureTiltUpArgSlot = 1;
inline constexpr uint32_t kGestureTiltDownArgSlot = 2;
inline constexpr uint32_t kGestureTiltLeftArgSlot = 3;
inline constexpr uint32_t kGestureTiltRightArgSlot = 4;
inline constexpr uint32_t kGestureFaceUpArgSlot = 5;
inline constexpr uint32_t kGestureFaceDownArgSlot = 6;
inline constexpr uint32_t kGestureFreefallArgSlot = 7;

namespace detail
{

/** The gesture code the present modifier matches; an absent modifier matches shake. */
inline AccelerometerGesture selectGesture(Span<const Value> args)
{
    if (hasArg(args, kGestureShakeArgSlot))
    {
        return AccelerometerGesture::Shake;
    }
    if (hasArg(args, kGestureTiltUpArgSlot))
    {
        return AccelerometerGesture::TiltUp;
    }
    if (hasArg(args, kGestureTiltDownArgSlot))
    {
        return AccelerometerGesture::TiltDown;
    }
    if (hasArg(args, kGestureTiltLeftArgSlot))
    {
        return AccelerometerGesture::TiltLeft;
    }
    if (hasArg(args, kGestureTiltRightArgSlot))
    {
        return AccelerometerGesture::TiltRight;
    }
    if (hasArg(args, kGestureFaceUpArgSlot))
    {
        return AccelerometerGesture::FaceUp;
    }
    if (hasArg(args, kGestureFaceDownArgSlot))
    {
        return AccelerometerGesture::FaceDown;
    }
    if (hasArg(args, kGestureFreefallArgSlot))
    {
        return AccelerometerGesture::Freefall;
    }
    return AccelerometerGesture::Shake;
}

/** Whether `gesture` is something that happens, such as a shake, and not a posture the device stays
 * in. */
inline bool isMomentaryGesture(AccelerometerGesture gesture)
{
    return gesture == AccelerometerGesture::Shake || gesture == AccelerometerGesture::Freefall;
}

} // namespace detail

/**
 * Gesture sensor body: polls the current gesture code and compares it with the
 * gesture the present modifier slot selects (all absent selects shake). The
 * postures (the four tilts and the two faces) are true on every tick the device
 * is in them. Shake and freefall are true only on the tick they begin; one
 * already under way at the first evaluation after a page enter does not count.
 * The per-callsite state is a boolean: whether the gesture was recognized at the
 * last evaluation. `hostData` is the bound {@link DevicePorts}. Mirrors the
 * wodal gesture-sensor oracle.
 */
inline Value execGestureSensor(void *hostData, ExecutionContext &ctx, Span<const Value> args)
{
    DevicePorts &ports = *static_cast<DevicePorts *>(hostData);
    const AccelerometerGesture gesture = detail::selectGesture(args);
    const bool isRecognized = ports.accelerometer->getGesture() == static_cast<uint16_t>(gesture);
    if (!detail::isMomentaryGesture(gesture))
    {
        return Value::boolean(isRecognized);
    }
    const bool wasRecognized =
        ctx.hasCallSiteState() ? ctx.callSiteState().asBoolean() : isRecognized;
    ctx.setCallSiteState(Value::boolean(isRecognized));
    return Value::boolean(isRecognized && !wasRecognized);
}

/**
 * Page-activation hook of the gesture sensor: drops the bound call site's state
 * so the next evaluation takes the gesture under way as its baseline.
 */
inline void gestureSensorPageEntered(void *hostData, ExecutionContext &ctx)
{
    static_cast<void>(hostData);
    ctx.clearCallSiteState();
}

} // namespace wendoo
