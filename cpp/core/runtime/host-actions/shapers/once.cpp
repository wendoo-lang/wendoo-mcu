#include "core/runtime/host-actions/shapers/once.h"

#include <cstdint>

namespace wendoo {

namespace {

/** Arg slot of the signal: the bit `once` reads. */
constexpr uint32_t kSignalSlot = 0;

} // namespace

void oncePageEntered(void* hostData, ExecutionContext& ctx) {
  static_cast<void>(hostData);
  ctx.setCallSiteState(kFalseValue);
}

Value execOnce(void* hostData, ExecutionContext& ctx, Span<const Value> args) {
  static_cast<void>(hostData);
  const bool bit =
      kSignalSlot < args.size() && args[kSignalSlot].isBoolean() && args[kSignalSlot].asBoolean();
  const bool previous = ctx.hasCallSiteState() && ctx.callSiteState().asBoolean();
  ctx.setCallSiteState(bit ? kTrueValue : kFalseValue);
  return bit && !previous ? kTrueValue : kFalseValue;
}

} // namespace wendoo
