#include "core/runtime/host-actions/shapers/count.h"

#include <cstdint>

#include "core/runtime/host-actions/core-host-action-env.h"
#include "core/runtime/managed-heap.h"
#include "core/runtime/mc-number.h"
#include "core/runtime/program.h"

namespace wendoo {

namespace {

/** Arg slot of the signal: the bit `count` reads. */
constexpr uint32_t kSignalSlot = 0;

/** List index of the rising samples counted. */
constexpr int32_t kRisesIndex = 0;
/** List index of the bit last read. */
constexpr int32_t kPreviousIndex = 1;
/** Number of elements in the state list. */
constexpr uint32_t kStateSize = 2;

/**
 * Allocates a fresh `[rises=0, previous=false]` state list into `out`. Returns
 * false when the heap cannot back it.
 */
bool createCountState(CoreHostActionEnv& env, Value& out) {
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

void countPageEntered(void* hostData, ExecutionContext& ctx) {
  static_cast<void>(hostData);
  ctx.clearCallSiteState();
}

Value execCount(void* hostData, ExecutionContext& ctx, Span<const Value> args) {
  CoreHostActionEnv& env = *static_cast<CoreHostActionEnv*>(hostData);
  const bool bit =
      kSignalSlot < args.size() && args[kSignalSlot].isBoolean() && args[kSignalSlot].asBoolean();
  if (!ctx.hasCallSiteState()) {
    Value created;
    if (!createCountState(env, created)) {
      return Value::number(0);
    }
    ctx.setCallSiteState(created);
  }
  ListObject* state = env.heap->list(ctx.callSiteState());
  mc_number_t rises = env.heap->listGet(state, kRisesIndex).asNumber();
  if (bit && !env.heap->listGet(state, kPreviousIndex).asBoolean()) {
    rises += 1;
    env.heap->listSet(state, kRisesIndex, Value::number(rises));
  }
  env.heap->listSet(state, kPreviousIndex, bit ? kTrueValue : kFalseValue);
  return Value::number(rises);
}

} // namespace wendoo
