#include "core/runtime/host-actions/shapers/linger.h"

#include <cstdint>

#include "core/runtime/host-actions/shapers/duration.h"
#include "core/runtime/mc-number.h"

namespace wendoo {

namespace {

/** Arg slot of the signal: the bit `linger` reads. */
constexpr uint32_t kSignalSlot = 0;
/** The duration in seconds when it is left out. */
constexpr mc_number_t kDefaultSeconds = 1;

} // namespace

void lingerPageEntered(void* hostData, ExecutionContext& ctx) {
  static_cast<void>(hostData);
  ctx.clearCallSiteState();
}

Value execLinger(void* hostData, ExecutionContext& ctx, Span<const Value> args) {
  static_cast<void>(hostData);
  const bool bit =
      kSignalSlot < args.size() && args[kSignalSlot].isBoolean() && args[kSignalSlot].asBoolean();
  if (bit) {
    ctx.setCallSiteState(Value::number(ctx.time));
  }
  mc_number_t duration = 0;
  if (!timingDurationMs(args, kDefaultSeconds, duration)) {
    return kFalseValue;
  }
  if (bit) {
    return kTrueValue;
  }
  if (!ctx.hasCallSiteState()) {
    return kFalseValue;
  }
  const mc_number_t since = ctx.time - ctx.callSiteState().asNumber();
  return since < duration ? kTrueValue : kFalseValue;
}

} // namespace wendoo
