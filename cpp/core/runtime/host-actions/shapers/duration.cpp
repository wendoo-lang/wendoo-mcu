#include "core/runtime/host-actions/shapers/duration.h"

#include "core/runtime/duration-ms.h"

namespace wendoo {

bool timingDurationMs(Span<const Value> args, mc_number_t defaultSeconds, mc_number_t& out) {
  if (kTimingDurationSlot >= args.size() || args[kTimingDurationSlot].isNil()) {
    out = durationMs(defaultSeconds);
    return true;
  }
  const Value& duration = args[kTimingDurationSlot];
  if (!duration.isNumber() || duration.asNumber() != duration.asNumber()) {
    return false;
  }
  out = durationMs(duration.asNumber());
  return true;
}

} // namespace wendoo
