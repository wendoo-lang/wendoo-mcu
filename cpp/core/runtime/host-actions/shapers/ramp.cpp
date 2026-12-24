#include "core/runtime/host-actions/shapers/ramp.h"

#include <cstdint>

#include "core/runtime/host-actions/shapers/duration.h"
#include "core/runtime/mc-number.h"

namespace wendoo {

namespace {

/** Arg slot of the signal: the bit `ramp` reads. */
constexpr uint32_t kSignalSlot = 0;
/** The duration in seconds when it is left out. */
constexpr mc_number_t kDefaultSeconds = 1;

} // namespace

void rampPageEntered(void* hostData, ExecutionContext& ctx) {
  static_cast<void>(hostData);
  ctx.clearCallSiteState();
}

Value execRamp(void* hostData, ExecutionContext& ctx, Span<const Value> args) {
  static_cast<void>(hostData);
  const bool bit =
      kSignalSlot < args.size() && args[kSignalSlot].isBoolean() && args[kSignalSlot].asBoolean();
  if (!bit) {
    ctx.clearCallSiteState();
    return Value::number(0);
  }
  if (!ctx.hasCallSiteState()) {
    ctx.setCallSiteState(Value::number(ctx.time));
  }
  mc_number_t duration = 0;
  if (!timingDurationMs(args, kDefaultSeconds, duration)) {
    return Value::number(0);
  }
  const mc_number_t elapsed = ctx.time - ctx.callSiteState().asNumber();
  if (elapsed >= duration) {
    return Value::number(1);
  }
  return Value::number(elapsed / duration);
}

} // namespace wendoo
