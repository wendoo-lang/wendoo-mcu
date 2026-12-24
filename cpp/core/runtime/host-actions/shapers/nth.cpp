#include "core/runtime/host-actions/shapers/nth.h"

#include <cstdint>

#include "core/runtime/host-actions/core-host-action-env.h"
#include "core/runtime/managed-heap.h"
#include "core/runtime/mc-number.h"
#include "core/runtime/program.h"

namespace wendoo {

namespace {

/** Arg slot of the signal: the bit `nth` reads. */
constexpr uint32_t kSignalSlot = 0;
/** Arg slot of `n`. */
constexpr uint32_t kEverySlot = 1;
/** `n` when it is left out. */
constexpr mc_number_t kDefaultEvery = 2;

/** List index of the rising samples counted since the last firing. */
constexpr int32_t kCountIndex = 0;
/** List index of the bit last read. */
constexpr int32_t kPreviousIndex = 1;
/** Number of elements in the state list. */
constexpr uint32_t kStateSize = 2;

/**
 * Allocates a fresh `[count=0, previous=false]` state list into `out`. Returns
 * false when the heap cannot back it.
 */
bool createNthState(CoreHostActionEnv& env, Value& out) {
  Value listValue;
  if (!env.heap->newList(kNoTypeIdx, env.roots, listValue)) {
    return false;
  }
  ManagedHeap::Pin pin(*env.heap, listValue);
  ListObject* obj = env.heap->list(listValue);
  if (!env.heap->listReserve(obj, kStateSize, env.roots)) {
    return false;
  }
  env.heap->listPush(obj, Value::number(0), env.roots);
  env.heap->listPush(obj, kFalseValue, env.roots);
  out = listValue;
  return true;
}

} // namespace

void nthPageEntered(void* hostData, ExecutionContext& ctx) {
  static_cast<void>(hostData);
  ctx.clearCallSiteState();
}

Value execNth(void* hostData, ExecutionContext& ctx, Span<const Value> args) {
  CoreHostActionEnv& env = *static_cast<CoreHostActionEnv*>(hostData);
  const bool bit =
      kSignalSlot < args.size() && args[kSignalSlot].isBoolean() && args[kSignalSlot].asBoolean();
  if (!ctx.hasCallSiteState()) {
    Value created;
    if (!createNthState(env, created)) {
      return kFalseValue;
    }
    ctx.setCallSiteState(created);
  }
  ListObject* state = env.heap->list(ctx.callSiteState());
  const bool rises = bit && !env.heap->listGet(state, kPreviousIndex).asBoolean();
  env.heap->listSet(state, kPreviousIndex, bit ? kTrueValue : kFalseValue);

  mc_number_t every = kDefaultEvery;
  if (kEverySlot < args.size() && !args[kEverySlot].isNil()) {
    const Value& everyArg = args[kEverySlot];
    if (!everyArg.isNumber() || everyArg.asNumber() != everyArg.asNumber()) {
      return kFalseValue;
    }
    every = everyArg.asNumber();
  }
  if (!rises) {
    return kFalseValue;
  }
  const mc_number_t count = env.heap->listGet(state, kCountIndex).asNumber() + 1;
  const bool fires = !(count < every);
  env.heap->listSet(state, kCountIndex, Value::number(fires ? 0 : count));
  return fires ? kTrueValue : kFalseValue;
}

} // namespace wendoo
