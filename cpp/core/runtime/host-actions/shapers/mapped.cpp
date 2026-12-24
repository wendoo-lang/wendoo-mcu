#include "core/runtime/host-actions/shapers/mapped.h"

#include <cstdint>

#include "core/runtime/mc-number.h"

namespace wendoo {

namespace {

/** Arg slot of the signal: the number `mapped` reads. */
constexpr uint32_t kSignalSlot = 0;
/** Arg slot of the input range's low end, `from`. */
constexpr uint32_t kFromSlot = 1;
/** Arg slot of the input range's high end, the input `to`. */
constexpr uint32_t kInputToSlot = 2;
/** Arg slot of the output range's low end, `as`. */
constexpr uint32_t kAsSlot = 3;
/** Arg slot of the output range's high end, the output `to`. */
constexpr uint32_t kOutputToSlot = 4;

/** The input range's low end when `from` is left out. */
constexpr mc_number_t kDefaultInLow = 0;
/** The output range's low end when `as` is left out. */
constexpr mc_number_t kDefaultOutLow = 0;
/** The output range's high end when the output `to` is left out. */
constexpr mc_number_t kDefaultOutHigh = 1;

/** The number in arg slot `slot`, or `fallback` when the slot holds none. */
mc_number_t numberOr(Span<const Value> args, uint32_t slot, mc_number_t fallback) {
  return slot < args.size() && args[slot].isNumber() ? args[slot].asNumber() : fallback;
}

} // namespace

Value execMapped(void* hostData, ExecutionContext& ctx, Span<const Value> args) {
  static_cast<void>(hostData);
  static_cast<void>(ctx);
  if (kInputToSlot >= args.size() || !args[kInputToSlot].isNumber()) {
    return kNilValue;
  }
  const mc_number_t input = args[kSignalSlot].asNumber();
  const mc_number_t inLow = numberOr(args, kFromSlot, kDefaultInLow);
  const mc_number_t outLow = numberOr(args, kAsSlot, kDefaultOutLow);
  const mc_number_t outHigh = numberOr(args, kOutputToSlot, kDefaultOutHigh);
  const mc_number_t span = args[kInputToSlot].asNumber() - inLow;
  if (span == 0) {
    return Value::number(outLow);
  }
  const mc_number_t offset = input - inLow;
  const mc_number_t t = offset / span;
  if (t <= 0) {
    return Value::number(outLow);
  }
  if (t >= 1) {
    return Value::number(outHigh);
  }
  const mc_number_t outSpan = outHigh - outLow;
  const mc_number_t scaled = t * outSpan;
  return Value::number(outLow + scaled);
}

} // namespace wendoo
