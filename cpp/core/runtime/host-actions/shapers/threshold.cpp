#include "core/runtime/host-actions/shapers/threshold.h"

#include <cstdint>

#include "core/runtime/mc-number.h"

namespace wendoo {

namespace {

/** Arg slot of the signal: the number `threshold` reads. */
constexpr uint32_t kSignalSlot = 0;
/** Arg slot of the rise bound, `above`. */
constexpr uint32_t kAboveSlot = 1;
/** Arg slot of the fall bound, `below`. */
constexpr uint32_t kBelowSlot = 2;
/** The rise bound when `above` is left out. */
constexpr mc_number_t kDefaultRise = 0.5f;

} // namespace

void thresholdPageEntered(void* hostData, ExecutionContext& ctx) {
  static_cast<void>(hostData);
  ctx.setCallSiteState(kFalseValue);
}

Value execThreshold(void* hostData, ExecutionContext& ctx, Span<const Value> args) {
  static_cast<void>(hostData);
  const mc_number_t input = args[kSignalSlot].asNumber();
  const mc_number_t rise = kAboveSlot < args.size() && args[kAboveSlot].isNumber()
                               ? args[kAboveSlot].asNumber()
                               : kDefaultRise;
  mc_number_t fall;
  if (kBelowSlot < args.size() && args[kBelowSlot].isNumber()) {
    fall = args[kBelowSlot].asNumber();
  } else {
    const mc_number_t band = __builtin_fabsf(rise) / 10;
    fall = rise - band;
  }
  bool held = ctx.hasCallSiteState() && ctx.callSiteState().asBoolean();
  if (input >= rise) {
    held = true;
  } else if (input <= fall) {
    held = false;
  }
  const Value result = held ? kTrueValue : kFalseValue;
  ctx.setCallSiteState(result);
  return result;
}

} // namespace wendoo
