#include "core/runtime/host-actions/shapers/sustained.h"

#include <cstdint>

#include "core/runtime/host-actions/shapers/duration.h"
#include "core/runtime/mc-number.h"

namespace wendoo {

namespace {

/** Arg slot of the signal: the bit `sustained` reads. */
constexpr uint32_t kSignalSlot = 0;
/** The duration in seconds when it is left out. */
constexpr mc_number_t kDefaultSeconds = 1;

} // namespace

void sustainedPageEntered(void* hostData, ExecutionContext& ctx) {
  static_cast<void>(hostData);
  ctx.clearCallSiteState();
}

Value execSustained(void* hostData, ExecutionContext& ctx, Span<const Value> args) {
  static_cast<void>(hostData);
  const bool bit =
      kSignalSlot < args.size() && args[kSignalSlot].isBoolean() && args[kSignalSlot].asBoolean();
  if (!bit) {
    ctx.clearCallSiteState();
    return kFalseValue;
  }
  if (!ctx.hasCallSiteState()) {
    ctx.setCallSiteState(Value::number(ctx.time));
  }
  mc_number_t duration = 0;
  if (!timingDurationMs(args, kDefaultSeconds, duration)) {
    return kFalseValue;
  }
  const mc_number_t held = ctx.time - ctx.callSiteState().asNumber();
  return held >= duration ? kTrueValue : kFalseValue;
}

} // namespace wendoo
