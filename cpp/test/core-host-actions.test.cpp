#include "doctest/doctest.h"

#include "core/runtime/core-host-actions.h"
#include "core/runtime/core-host-functions.h"
#include "core/runtime/execution-context.h"
#include "core/runtime/host-action.h"
#include "core/runtime/host-actions/core-host-action-bindings.h"
#include "core/runtime/managed-heap.h"
#include "core/runtime/mc-number.h"
#include "core/runtime/region-arena.h"
#include "core/runtime/value.h"

#include <cstdint>
#include <iterator>
#include <vector>

using wendoo::callCoreHostFunction;
using wendoo::CoreFuncId;
using wendoo::CoreHostActionEnv;
using wendoo::ExecutionContext;
using wendoo::findHostActionById;
using wendoo::GcMarker;
using wendoo::GcRoots;
using wendoo::HostActionBinding;
using wendoo::HostCallEnv;
using wendoo::kCoreHostActions;
using wendoo::makeCoreHostActionBindings;
using wendoo::ManagedHeap;
using wendoo::mc_number_t;
using wendoo::RandomStream;
using wendoo::RegionArena;
using wendoo::Span;
using wendoo::TARGET_ACTION_ID_BASE;
using wendoo::Value;
using wendoo::VmRng;
namespace CoreHostActions = wendoo::CoreHostActions;

TEST_CASE("action partition constant matches the TS declaration") {
  CHECK(TARGET_ACTION_ID_BASE == 1024);
}

TEST_CASE("core host-action ids are wire-stable") {
  CHECK(CoreHostActions::SwitchPage.actionId == 0);
  CHECK(CoreHostActions::RestartPage.actionId == 1);
  CHECK(CoreHostActions::Yield.actionId == 2);
  CHECK(CoreHostActions::Random.actionId == 3);
  CHECK(CoreHostActions::OnPageEntered.actionId == 4);
  CHECK(CoreHostActions::Timeout.actionId == 5);
  CHECK(CoreHostActions::CurrentPage.actionId == 6);
  CHECK(CoreHostActions::PreviousPage.actionId == 7);
  CHECK(CoreHostActions::Otherwise.actionId == 8);
  CHECK(CoreHostActions::RuleTrigger.actionId == 9);
  CHECK(CoreHostActions::Once.actionId == 10);
  CHECK(CoreHostActions::Threshold.actionId == 11);
  CHECK(CoreHostActions::Count.actionId == 12);
  CHECK(CoreHostActions::Invert.actionId == 13);
  CHECK(CoreHostActions::Latch.actionId == 14);
  CHECK(CoreHostActions::Toggle.actionId == 15);
  CHECK(CoreHostActions::Nth.actionId == 16);
  CHECK(CoreHostActions::Sustained.actionId == 17);
  CHECK(CoreHostActions::Linger.actionId == 18);
  CHECK(CoreHostActions::Cooldown.actionId == 19);
  CHECK(CoreHostActions::Mapped.actionId == 20);
  CHECK(CoreHostActions::Changed.actionId == 21);
  CHECK(CoreHostActions::Smoothed.actionId == 22);
  CHECK(CoreHostActions::Ramp.actionId == 23);
}

TEST_CASE("core host-action fnIds reference the declared core funcIds") {
  CHECK(CoreHostActions::SwitchPage.fnId == static_cast<uint32_t>(CoreFuncId::ActuatorSwitchPage));
  CHECK(CoreHostActions::SwitchPage.fnId == 57);
  CHECK(CoreHostActions::RestartPage.fnId == 58);
  CHECK(CoreHostActions::Yield.fnId == 59);
  CHECK(CoreHostActions::Random.fnId == 52);
  CHECK(CoreHostActions::OnPageEntered.fnId == 53);
  CHECK(CoreHostActions::Timeout.fnId == 54);
  CHECK(CoreHostActions::CurrentPage.fnId == 55);
  CHECK(CoreHostActions::PreviousPage.fnId == 56);
  CHECK(CoreHostActions::Otherwise.fnId == 106);
  CHECK(CoreHostActions::RuleTrigger.fnId == static_cast<uint32_t>(CoreFuncId::SensorRuleTrigger));
  CHECK(CoreHostActions::RuleTrigger.fnId == 107);
  CHECK(CoreHostActions::Once.fnId == 108);
  CHECK(CoreHostActions::Threshold.fnId == 110);
  CHECK(CoreHostActions::Count.fnId == 111);
  CHECK(CoreHostActions::Invert.fnId == 112);
  CHECK(CoreHostActions::Latch.fnId == 113);
  CHECK(CoreHostActions::Toggle.fnId == 114);
  CHECK(CoreHostActions::Nth.fnId == 115);
  CHECK(CoreHostActions::Sustained.fnId == 116);
  CHECK(CoreHostActions::Linger.fnId == 117);
  CHECK(CoreHostActions::Cooldown.fnId == 118);
  CHECK(CoreHostActions::Mapped.fnId == 119);
  CHECK(CoreHostActions::Changed.fnId == 120);
  CHECK(CoreHostActions::Smoothed.fnId == 121);
  CHECK(CoreHostActions::Ramp.fnId == 122);
}

TEST_CASE("record table covers every action densely in action-id order") {
  REQUIRE(std::size(kCoreHostActions) == 24);
  for (uint32_t i = 0; i < std::size(kCoreHostActions); i++) {
    CHECK(kCoreHostActions[i].actionId == i);
    CHECK(kCoreHostActions[i].actionId < TARGET_ACTION_ID_BASE);
  }
}

namespace {

/** Roots covering one execution context's per-callsite host-state slots. */
struct CtxRoots : GcRoots {
  ExecutionContext* ctx = nullptr;

  void enumerateRoots(GcMarker& marker) override {
    for (size_t i = 0; i < ctx->callSiteStates.size(); i++) {
      if (ctx->callSiteStatePresent[i]) {
        marker.mark(ctx->callSiteStates[i]);
      }
    }
  }
};

/** Drives the timeout sensor over `tickCount` thinks at `tickMs` each from base
 *  uptime `baseMs`, collecting the heap each tick (as the device host loop does),
 *  and returns the 1-based ticks on which it fired. */
std::vector<int> runTimeoutTicks(mc_number_t baseMs, mc_number_t tickMs, int tickCount) {
  std::vector<uint8_t> arenaStorage(64 * 1024);
  RegionArena arena(Span<uint8_t>(arenaStorage.data(), arenaStorage.size()));
  ManagedHeap heap(arena);

  ExecutionContext ctx;
  std::vector<uint8_t> ctxStorage(4 * 1024);
  RegionArena ctxArena(Span<uint8_t>(ctxStorage.data(), ctxStorage.size()));
  REQUIRE(ctx.bindSlots(ctxArena, 0, 1, 0));
  ctx.currentCallSiteId = 0;

  CtxRoots roots;
  roots.ctx = &ctx;
  CoreHostActionEnv env;
  env.heap = &heap;
  env.roots = &roots;

  auto bindings = makeCoreHostActionBindings(env);
  const HostActionBinding* timeout =
      findHostActionById({bindings.data(), bindings.size()}, CoreHostActions::Timeout.actionId);
  REQUIRE(timeout != nullptr);
  REQUIRE(timeout->onPageEntered != nullptr);
  REQUIRE(timeout->execSync != nullptr);

  timeout->onPageEntered(timeout->hostData, ctx);

  std::vector<int> fired;
  for (int i = 0; i < tickCount; i++) {
    ctx.time = baseMs + static_cast<mc_number_t>(i + 1) * tickMs;
    ctx.currentTick++;
    const Value result = timeout->execSync(timeout->hostData, ctx, Span<const Value>{});
    if (result.isBoolean() && result.asBoolean()) {
      fired.push_back(i + 1);
    }
    heap.collect(roots);
  }
  return fired;
}

} // namespace

TEST_CASE("the timeout sensor fires at the device tick cadence (16 ms thinks)") {
  // Mirrors the firmware host loop: 16 ms thinks from boot. A default 1 s timeout
  // should fire once each second (first cross of the 1000 ms mark), never on entry.
  const std::vector<int> fired = runTimeoutTicks(0, 16, 130);
  REQUIRE(fired.size() == 2);
  CHECK(fired[0] == 64);
  CHECK(fired[1] == 127);
}

TEST_CASE("the timeout sensor rounds its delay to milliseconds before adding it to the time") {
  std::vector<uint8_t> arenaStorage(4 * 1024);
  RegionArena arena(Span<uint8_t>(arenaStorage.data(), arenaStorage.size()));
  ManagedHeap heap(arena);
  ExecutionContext ctx;
  std::vector<uint8_t> ctxStorage(1024);
  RegionArena ctxArena(Span<uint8_t>(ctxStorage.data(), ctxStorage.size()));
  REQUIRE(ctx.bindSlots(ctxArena, 0, 1, 0));
  ctx.currentCallSiteId = 0;
  ctx.currentTick = 1;
  ctx.time = 5000;
  CoreHostActionEnv env;
  env.heap = &heap;

  // A single fused multiply-add of this delay and time rounds to 33666.66797.
  const Value delay = Value::number(28.666666f);
  CHECK_FALSE(wendoo::execTimeout(&env, ctx, {&delay, 1}).asBoolean());
  const Value fireTime =
      heap.listGet(heap.list(ctx.callSiteState()), wendoo::kTimeoutFireTimeIndex);
  CHECK(fireTime.asNumber() == 33666.6640625f);
}

TEST_CASE("the random sensor reads a draw that rounds to 1 as the largest number below 1") {
  struct : RandomStream {
    mc_number_t next() override { return 1.0f; }
  } stream;
  CoreHostActionEnv env;
  env.rng = &stream;
  ExecutionContext ctx;
  const Value result = wendoo::execRandom(&env, ctx, {});
  CHECK(result.asNumber() == 0x1.fffffep-1f);
}

TEST_CASE("the random sensor yields the surface rng stream") {
  VmRng rng;
  VmRng reference;
  CoreHostActionEnv env;
  env.rng = &rng;
  auto bindings = makeCoreHostActionBindings(env);
  const HostActionBinding* random =
      findHostActionById({bindings.data(), bindings.size()}, CoreHostActions::Random.actionId);
  REQUIRE(random != nullptr);

  ExecutionContext ctx;
  for (int i = 0; i < 4; i++) {
    const Value result = random->execSync(random->hostData, ctx, Span<const Value>{});
    REQUIRE(result.isNumber());
    CHECK(result.asNumber() == reference.next());
  }
}

namespace {

/** A host-injected random stream yielding a fixed sequence of draws, in order. */
struct ScriptedRandomStream final : RandomStream {
  static constexpr mc_number_t kDraws[] = {0.5f, 0.25f, 0.75f};

  mc_number_t next() override { return kDraws[drawn++]; }

  size_t drawn = 0;
};

} // namespace

TEST_CASE("the random sensor and MathRandom draw in turn from one injected stream") {
  ScriptedRandomStream stream;
  CoreHostActionEnv env;
  env.rng = &stream;
  auto bindings = makeCoreHostActionBindings(env);
  const HostActionBinding* random =
      findHostActionById({bindings.data(), bindings.size()}, CoreHostActions::Random.actionId);
  REQUIRE(random != nullptr);
  HostCallEnv callEnv;
  callEnv.rng = &stream;
  ExecutionContext ctx;

  const Value first = random->execSync(random->hostData, ctx, Span<const Value>{});
  Value second;
  REQUIRE(
      callCoreHostFunction(CoreFuncId::MathRandom, Span<const Value>{}, callEnv, second).isOk());
  const Value third = random->execSync(random->hostData, ctx, Span<const Value>{});

  REQUIRE(first.isNumber());
  REQUIRE(second.isNumber());
  REQUIRE(third.isNumber());
  CHECK(first.asNumber() == 0.5f);
  CHECK(second.asNumber() == 0.25f);
  CHECK(third.asNumber() == 0.75f);
  CHECK(stream.drawn == 3);
}
