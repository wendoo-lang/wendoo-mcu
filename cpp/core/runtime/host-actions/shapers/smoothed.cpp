#include "core/runtime/host-actions/shapers/smoothed.h"

#include <cstdint>

#include "core/runtime/host-actions/core-host-action-env.h"
#include "core/runtime/host-actions/shapers/duration.h"
#include "core/runtime/managed-heap.h"
#include "core/runtime/mc-number.h"
#include "core/runtime/program.h"

namespace wendoo {

namespace {

/** Arg slot of the signal: the number `smoothed` reads. */
constexpr uint32_t kSignalSlot = 0;
/** The duration in seconds when it is left out. */
constexpr mc_number_t kDefaultSeconds = 0.5f;

/** List index of the number the line starts from. */
constexpr int32_t kFromIndex = 0;
/** List index of the number the line ends at. */
constexpr int32_t kToIndex = 1;
/** List index of the time, in milliseconds, the line started. */
constexpr int32_t kSinceIndex = 2;
/** Number of elements in the state list. */
constexpr uint32_t kStateSize = 3;

/**
 * Allocates a state list holding the line at `input` from `time` into `out`.
 * Returns false when the heap cannot back it.
 */
bool createLine(CoreHostActionEnv& env, mc_number_t input, mc_number_t time, Value& out) {
  Value listValue;
  if (!env.heap->newList(kNoTypeIdx, env.roots, listValue)) {
    return false;
  }
  ManagedHeap::Pin pin(*env.heap, listValue);
  ListObject* line = env.heap->list(listValue);
  if (!env.heap->listReserve(line, kStateSize, env.roots)) {
    return false;
  }
  env.heap->listPush(line, Value::number(input), env.roots);
  env.heap->listPush(line, Value::number(input), env.roots);
  env.heap->listPush(line, Value::number(time), env.roots);
  out = listValue;
  return true;
}

/** Replaces the line kept in `line`. */
void setLine(ManagedHeap& heap, ListObject* line, mc_number_t from, mc_number_t to,
             mc_number_t since) {
  heap.listSet(line, kFromIndex, Value::number(from));
  heap.listSet(line, kToIndex, Value::number(to));
  heap.listSet(line, kSinceIndex, Value::number(since));
}

/**
 * The value at `time` of the line from `from` at `since` to `to` a `duration`
 * in milliseconds later, each step rounded on its own.
 */
mc_number_t lineValueAt(mc_number_t from, mc_number_t to, mc_number_t since, mc_number_t time,
                        mc_number_t duration) {
  const mc_number_t elapsed = time - since;
  if (elapsed >= duration) {
    return to;
  }
  const mc_number_t share = elapsed / duration;
  const mc_number_t distance = to - from;
  const mc_number_t moved = distance * share;
  return from + moved;
}

} // namespace

void smoothedPageEntered(void* hostData, ExecutionContext& ctx) {
  static_cast<void>(hostData);
  ctx.clearCallSiteState();
}

Value execSmoothed(void* hostData, ExecutionContext& ctx, Span<const Value> args) {
  CoreHostActionEnv& env = *static_cast<CoreHostActionEnv*>(hostData);
  const mc_number_t input = args[kSignalSlot].asNumber();
  if (!ctx.hasCallSiteState()) {
    Value created;
    if (createLine(env, input, ctx.time, created)) {
      ctx.setCallSiteState(created);
    }
    return Value::number(input);
  }
  ListObject* line = env.heap->list(ctx.callSiteState());
  mc_number_t duration = 0;
  if (!timingDurationMs(args, kDefaultSeconds, duration)) {
    setLine(*env.heap, line, input, input, ctx.time);
    return Value::number(input);
  }
  const mc_number_t to = env.heap->listGet(line, kToIndex).asNumber();
  const mc_number_t value =
      lineValueAt(env.heap->listGet(line, kFromIndex).asNumber(), to,
                  env.heap->listGet(line, kSinceIndex).asNumber(), ctx.time, duration);
  if (value != value) {
    setLine(*env.heap, line, input, input, ctx.time);
    return Value::number(input);
  }
  if (input != to) {
    setLine(*env.heap, line, value, input, ctx.time);
    return Value::number(duration <= 0 ? input : value);
  }
  return Value::number(value);
}

} // namespace wendoo
