#include "core/runtime/host-actions/shapers/latch.h"

#include <cstdint>

namespace wendoo {

namespace {

/** Arg slot of the signal: the bit `latch` reads. */
constexpr uint32_t kSignalSlot = 0;

} // namespace

void latchPageEntered(void* hostData, ExecutionContext& ctx) {
  static_cast<void>(hostData);
  ctx.setCallSiteState(kFalseValue);
}

Value execLatch(void* hostData, ExecutionContext& ctx, Span<const Value> args) {
  static_cast<void>(hostData);
  const bool bit =
      kSignalSlot < args.size() && args[kSignalSlot].isBoolean() && args[kSignalSlot].asBoolean();
  const bool held = (ctx.hasCallSiteState() && ctx.callSiteState().asBoolean()) || bit;
  const Value result = held ? kTrueValue : kFalseValue;
  ctx.setCallSiteState(result);
  return result;
}

} // namespace wendoo
