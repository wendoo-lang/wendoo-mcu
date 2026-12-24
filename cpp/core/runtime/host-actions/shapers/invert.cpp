#include "core/runtime/host-actions/shapers/invert.h"

#include <cstdint>

namespace wendoo {

namespace {

/** Arg slot of the signal: the bit `invert` reads. */
constexpr uint32_t kSignalSlot = 0;

} // namespace

Value execInvert(void* hostData, ExecutionContext& ctx, Span<const Value> args) {
  static_cast<void>(hostData);
  static_cast<void>(ctx);
  const bool bit =
      kSignalSlot < args.size() && args[kSignalSlot].isBoolean() && args[kSignalSlot].asBoolean();
  return bit ? kFalseValue : kTrueValue;
}

} // namespace wendoo
