#include "doctest/doctest.h"

#include "core/runtime/brain-runtime.h"
#include "core/runtime/core-host-actions.h"
#include "core/runtime/error-code.h"
#include "core/runtime/execution-context.h"
#include "core/runtime/fiber-scheduler.h"
#include "core/runtime/host-actions/core-host-action-bindings.h"
#include "core/runtime/host-actions/core-host-action-env.h"
#include "core/runtime/host-actions/shapers/count.h"
#include "core/runtime/managed-heap.h"
#include "core/runtime/region-arena.h"
#include "core/runtime/value.h"
#include "core/runtime/vm.h"
#include "vm-harness.h"

#include <cstdint>
#include <vector>

using wendoo::BrainRuntime;
using wendoo::CoreHostActionEnv;
using wendoo::ExecutionContext;
using wendoo::FiberScheduler;
using wendoo::ManagedHeap;
using wendoo::Op;
using wendoo::ProgramImage;
using wendoo::RegionArena;
using wendoo::RunResult;
using wendoo::RunStatus;
using wendoo::RuntimeSurface;
using wendoo::Span;
using wendoo::Value;
namespace CoreHostActions = wendoo::CoreHostActions;

namespace {

/** Records the result of every synchronous host action dispatch; faults go unrecorded. */
struct ResultObserver : wendoo::VmObserver {
  std::vector<Value> results;

  void onHostActionCall(uint32_t, uint32_t, Span<const Value>, const Value& result) override {
    results.push_back(result);
  }

  void onFiberFault(uint32_t, wendoo::ErrorCode) override {}
};

} // namespace

TEST_CASE("smoothed without heap room for its state gives its input and keeps nothing") {
  ProgramBuilder b;
  b.valueNil();
  b.beginFunction(1)
      .instr(Op::LOAD_LOCAL, 0)
      .instr(Op::PUSH_CONST_VAL, 0)
      .instr(Op::HOST_ACTION_CALL, static_cast<int32_t>(CoreHostActions::Smoothed.actionId), 2, 0)
      .instr(Op::RET);
  std::vector<uint8_t> storage(8 * 1024);
  const ProgramImage image = b.build(storage);

  // Room for no list object, then for a list object without its elements.
  for (const size_t heapBytes : {size_t{0}, size_t{64}}) {
    CAPTURE(heapBytes);
    std::vector<uint8_t> heapStorage(heapBytes + 1);
    RegionArena heapArena(Span<uint8_t>(heapStorage.data(), heapBytes));
    ManagedHeap heap(heapArena);
    CoreHostActionEnv env;
    env.heap = &heap;
    const auto bindings = wendoo::makeCoreHostActionBindings(env);

    std::vector<uint8_t> ctxStorage(1024);
    RegionArena ctxArena(Span<uint8_t>(ctxStorage.data(), ctxStorage.size()));
    ExecutionContext ctx;
    REQUIRE(ctx.bindSlots(ctxArena, 0, 1));
    const RuntimeSurface surface{&ctx, {bindings.data(), bindings.size()}, nullptr, &heap};

    for (const float input : {3.0f, 5.0f}) {
      ctx.time += 16.0f;
      const Value arg = Value::number(input);
      Machine machine;
      const RunResult result = runProgram(machine, image, {&arg, 1}, 100, surface);
      REQUIRE(result.status == RunStatus::Done);
      CHECK(result.result.asNumber() == input);
      CHECK_FALSE(ctx.callSiteStatePresent[0]);
    }
  }
}

TEST_CASE("count stays exact up to 2^24") {
  std::vector<uint8_t> heapStorage(1024);
  RegionArena heapArena(Span<uint8_t>(heapStorage.data(), heapStorage.size()));
  ManagedHeap heap(heapArena);
  CoreHostActionEnv env;
  env.heap = &heap;
  std::vector<uint8_t> ctxStorage(1024);
  RegionArena ctxArena(Span<uint8_t>(ctxStorage.data(), ctxStorage.size()));
  ExecutionContext ctx;
  REQUIRE(ctx.bindSlots(ctxArena, 0, 1));
  ctx.currentCallSiteId = 0;

  const Value low = wendoo::kFalseValue;
  const Value high = wendoo::kTrueValue;
  CHECK(wendoo::execCount(&env, ctx, {&low, 1}).asNumber() == 0.0f);
  heap.listSet(heap.list(ctx.callSiteState()), 0, Value::number(16777214.0f));

  CHECK(wendoo::execCount(&env, ctx, {&high, 1}).asNumber() == 16777215.0f);
  CHECK(wendoo::execCount(&env, ctx, {&low, 1}).asNumber() == 16777215.0f);
  CHECK(wendoo::execCount(&env, ctx, {&high, 1}).asNumber() == 16777216.0f);
}

TEST_CASE("once keeps its state across a page restart and resets it on page entry") {
  ProgramBuilder b;
  const int32_t onceId = static_cast<int32_t>(CoreHostActions::Once.actionId);
  b.poolString("first").poolString("second");
  b.valueBool(true);
  b.beginFunction()
      .instr(Op::PUSH_CONST_VAL, 0)
      .instr(Op::HOST_ACTION_CALL, onceId, 1, 0)
      .instr(Op::RET);
  b.ruleFunc(0);
  b.beginPage(0).pageRoot(0).pageHostCallSite(0, CoreHostActions::Once.actionId);
  b.beginPage(1);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  std::vector<uint8_t> arenaStorage(32 * 1024);
  RegionArena arena(Span<uint8_t>(arenaStorage.data(), arenaStorage.size()));
  CoreHostActionEnv env;
  const auto bindings = wendoo::makeCoreHostActionBindings(env);
  ExecutionContext ctx;
  ResultObserver observer;
  RuntimeSurface surface{&ctx, {bindings.data(), bindings.size()}, &observer};
  FiberScheduler scheduler(image, surface, arena, wendoo::test::kDeviceProfileCaps);
  BrainRuntime brain(image, scheduler, surface);
  REQUIRE(brain.startup().isOk());

  REQUIRE(brain.think(16.0f).isOk());
  REQUIRE(observer.results.size() == 1);
  CHECK(observer.results[0].asBoolean());

  // The signal was true before the restart, so it does not rise again after it.
  brain.requestPageChange(0);
  REQUIRE(brain.think(32.0f).isOk());
  REQUIRE(observer.results.size() == 2);
  CHECK_FALSE(observer.results[1].asBoolean());

  brain.requestPageChange(1);
  REQUIRE(brain.think(48.0f).isOk());
  REQUIRE(observer.results.size() == 2);
  brain.requestPageChange(0);
  REQUIRE(brain.think(64.0f).isOk());
  REQUIRE(observer.results.size() == 3);
  CHECK(observer.results[2].asBoolean());
}
