#include "core/runtime/host-actions/shapers/changed.h"

#include <cstdint>
#include <cstring>

#include "core/runtime/host-actions/core-host-action-env.h"
#include "core/runtime/managed-heap.h"
#include "core/runtime/mc-number.h"

namespace wendoo {

namespace {

/** Arg slot of the signal: the value `changed` reads. */
constexpr uint32_t kSignalSlot = 0;
/** Arg slot of the deadband amount, `by`. */
constexpr uint32_t kBySlot = 1;

/** Whether two strings hold the same bytes. */
bool sameString(const ManagedHeap& heap, const Value& a, const Value& b) {
  const char* aBytes = nullptr;
  const char* bBytes = nullptr;
  uint32_t aLength = 0;
  uint32_t bLength = 0;
  if (!heap.stringContent(a, aBytes, aLength) || !heap.stringContent(b, bBytes, bLength)) {
    return false;
  }
  return aLength == bLength && (aLength == 0 || memcmp(aBytes, bBytes, aLength) == 0);
}

/**
 * Whether `a` and `b` are the same value: of one kind and equal, two numbers
 * both not-a-number included, two enum values of one enum type and member.
 */
bool sameValue(const ManagedHeap& heap, const Value& a, const Value& b) {
  if (a.isNumber() && b.isNumber()) {
    const mc_number_t x = a.asNumber();
    const mc_number_t y = b.asNumber();
    return x == y || (x != x && y != y);
  }
  if (a.isBoolean() && b.isBoolean()) {
    return a.asBoolean() == b.asBoolean();
  }
  if (a.isString() && b.isString()) {
    return sameString(heap, a, b);
  }
  if (a.tag() == ValueTag::Enum && b.tag() == ValueTag::Enum) {
    return a.typeId() == b.typeId() && a.enumOrdinal() == b.enumOrdinal();
  }
  return false;
}

} // namespace

void changedPageEntered(void* hostData, ExecutionContext& ctx) {
  static_cast<void>(hostData);
  ctx.clearCallSiteState();
}

Value execChanged(void* hostData, ExecutionContext& ctx, Span<const Value> args) {
  const CoreHostActionEnv& env = *static_cast<CoreHostActionEnv*>(hostData);
  const Value input = args[kSignalSlot];
  if (!ctx.hasCallSiteState()) {
    ctx.setCallSiteState(input);
    return kFalseValue;
  }
  const Value kept = ctx.callSiteState();
  if (kBySlot < args.size() && args[kBySlot].isNumber() && input.isNumber() && kept.isNumber()) {
    if (kept.asNumber() != kept.asNumber()) {
      ctx.setCallSiteState(input);
      return kFalseValue;
    }
    const mc_number_t moved = __builtin_fabsf(input.asNumber() - kept.asNumber());
    if (!(moved > 0 && moved >= args[kBySlot].asNumber())) {
      return kFalseValue;
    }
    ctx.setCallSiteState(input);
    return kTrueValue;
  }
  ctx.setCallSiteState(input);
  return sameValue(*env.heap, input, kept) ? kFalseValue : kTrueValue;
}

} // namespace wendoo
