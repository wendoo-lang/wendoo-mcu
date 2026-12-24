#include "core/runtime/host-actions/shapers/toggle.h"

#include <cstdint>

#include "core/runtime/numeric.h"

namespace wendoo {

namespace {

/** Arg slot of the signal: the bit `toggle` reads. */
constexpr uint32_t kSignalSlot = 0;

/** Set in the state number while the held bit is on. */
constexpr uint32_t kHeldFlag = 1;
/** Set in the state number when the bit last read was true. */
constexpr uint32_t kPreviousFlag = 2;

} // namespace

void togglePageEntered(void* hostData, ExecutionContext& ctx) {
  static_cast<void>(hostData);
  ctx.setCallSiteState(Value::number(0));
}

Value execToggle(void* hostData, ExecutionContext& ctx, Span<const Value> args) {
  static_cast<void>(hostData);
  const bool bit =
      kSignalSlot < args.size() && args[kSignalSlot].isBoolean() && args[kSignalSlot].asBoolean();
  const uint32_t state =
      ctx.hasCallSiteState() ? toNonNegativeInteger(ctx.callSiteState().asNumber()) : 0;
  bool held = (state & kHeldFlag) != 0;
  if (bit && (state & kPreviousFlag) == 0) {
    held = !held;
  }
  const uint32_t next = (held ? kHeldFlag : 0) | (bit ? kPreviousFlag : 0);
  ctx.setCallSiteState(Value::number(static_cast<mc_number_t>(next)));
  return held ? kTrueValue : kFalseValue;
}

} // namespace wendoo
