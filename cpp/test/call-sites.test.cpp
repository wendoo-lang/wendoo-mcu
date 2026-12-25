#include "doctest/doctest.h"

#include "core/runtime/brain-runtime.h"
#include "core/runtime/core-func-id.h"
#include "core/runtime/core-type-atom-id.h"
#include "core/runtime/execution-context.h"
#include "core/runtime/fiber-scheduler.h"
#include "core/runtime/handle-table.h"
#include "core/runtime/host-action.h"
#include "core/runtime/host-function.h"
#include "core/runtime/managed-heap.h"
#include "core/runtime/type-registry.h"
#include "core/runtime/value.h"
#include "core/runtime/vm.h"
#include "device-profile-caps.h"
#include "targets/microbit-v2/abi/native-struct-bindings.h"
#include "targets/microbit-v2/abi/registered-struct-fields.h"
#include "vm-harness.h"

#include <cstdint>
#include <utility>
#include <vector>

using wendoo::AsyncHandle;
using wendoo::BrainRuntime;
using wendoo::ErrorCode;
using wendoo::ExecutionContext;
using wendoo::FiberScheduler;
using wendoo::HandleTable;
using wendoo::HostActionBinding;
using wendoo::kNilValue;
using wendoo::kNoCallSiteId;
using wendoo::kNoFuncId;
using wendoo::ManagedHeap;
using wendoo::Op;
using wendoo::ProgramImage;
using wendoo::RegionArena;
using wendoo::RunResult;
using wendoo::RunStatus;
using wendoo::RuntimeSurface;
using wendoo::Span;
using wendoo::Status;
using wendoo::TargetHostFuncBinding;
using wendoo::Value;
using wendoo::VmObserver;

namespace {

constexpr int32_t kCountActionId = 1;
constexpr int32_t kStatelessActionId = 2;
constexpr int32_t kKeepListActionId = 3;
constexpr int32_t kUnbindActionId = 4;
constexpr int32_t kCountFnId = static_cast<int32_t>(wendoo::TARGET_FUNC_ID_BASE);
constexpr int32_t kParkFnId = kCountFnId + 1;
constexpr int32_t kSettleThenFailFnId = kCountFnId + 2;
constexpr int32_t kUnbindFnId = kCountFnId + 3;

/** What the recording host bodies saw, in call order. */
struct HostLog {
  /** One counting call: the bound call site and the count it reached there. */
  struct Count {
    uint32_t callSiteId;
    float count;
  };
  std::vector<Count> counts;
  /** Dispatches of the asynchronous bodies. */
  uint32_t asyncCalls = 0;
  /** Heap the list-keeping body allocates from. */
  ManagedHeap* heap = nullptr;
  wendoo::GcRoots* roots = nullptr;
};

/** Counts its calls in the bound call site's host state and logs each count. */
Value countCall(void* hostData, ExecutionContext& ctx) {
  const Value count =
      Value::number(ctx.hasCallSiteState() ? ctx.callSiteState().asNumber() + 1 : 1.0f);
  ctx.setCallSiteState(count);
  static_cast<HostLog*>(hostData)->counts.push_back({ctx.currentCallSiteId, count.asNumber()});
  return count;
}

Value execCount(void* hostData, ExecutionContext& ctx, Span<const Value>) {
  return countCall(hostData, ctx);
}

Status execCountFn(void* hostData, ExecutionContext& ctx, Span<const Value>, Value& result) {
  result = countCall(hostData, ctx);
  return Status::ok();
}

/** Reads and clears its call site's state, so it keeps none. */
Value execStateless(void*, ExecutionContext& ctx, Span<const Value>) {
  static_cast<void>(ctx.hasCallSiteState());
  ctx.clearCallSiteState();
  return kNilValue;
}

/** Keeps a fresh list in its call site's state on the first call; returns the list's size. */
Value execKeepList(void* hostData, ExecutionContext& ctx, Span<const Value>) {
  HostLog& log = *static_cast<HostLog*>(hostData);
  if (!ctx.hasCallSiteState()) {
    Value list;
    REQUIRE(log.heap->newList(wendoo::kNoTypeIdx, log.roots, list));
    REQUIRE(log.heap->listPush(log.heap->list(list), Value::number(9.0f), log.roots));
    ctx.setCallSiteState(list);
  }
  return kNilValue;
}

/** Drops the bound call site, then reads, writes and clears host state regardless. */
void accessUnbound(ExecutionContext& ctx) {
  ctx.currentCallSiteId = kNoCallSiteId;
  CHECK_FALSE(ctx.hasCallSiteState());
  CHECK(ctx.callSiteState().isNil());
  CHECK_FALSE(ctx.setCallSiteState(Value::number(5.0f)));
  ctx.clearCallSiteState();
}

Value execUnbind(void*, ExecutionContext& ctx, Span<const Value>) {
  accessUnbound(ctx);
  return kNilValue;
}

Status execUnbindFn(void*, ExecutionContext& ctx, Span<const Value>, Value& result) {
  accessUnbound(ctx);
  result = kNilValue;
  return Status::ok();
}

/** Leaves its handle pending. */
Status execPark(void* hostData, ExecutionContext&, Span<const Value>, AsyncHandle) {
  static_cast<HostLog*>(hostData)->asyncCalls++;
  return Status::ok();
}

Status execSettleThenFail(void* hostData, ExecutionContext&, Span<const Value>,
                          AsyncHandle handle) {
  static_cast<HostLog*>(hostData)->asyncCalls++;
  handle.resolve(kNilValue);
  return Status::fail(ErrorCode::ScriptError);
}

struct FaultRecorder : VmObserver {
  std::vector<ErrorCode> faults;
  std::vector<uint32_t> bodyCallSites;

  void onHostActionCall(uint32_t, uint32_t, Span<const Value>, const Value&) override {}
  void onBytecodeActionCall(uint32_t, uint32_t callSiteId, Span<const Value>,
                            const Value&) override {
    bodyCallSites.push_back(callSiteId);
  }
  void onFiberFault(uint32_t, ErrorCode code) override { faults.push_back(code); }
};

/** A brain over `program`, its region apart from the decoded image. */
struct Brain {
  explicit Brain(ProgramBuilder& program)
      : image(program.build(imageStorage)), heap(arena, &image),
        actions{{kCountActionId, &execCount, nullptr, &log},
                {kStatelessActionId, &execStateless, nullptr, nullptr},
                {kKeepListActionId, &execKeepList, nullptr, &log},
                {kUnbindActionId, &execUnbind, nullptr, nullptr}},
        functions{{static_cast<uint32_t>(kCountFnId), &execCountFn, &log},
                  {static_cast<uint32_t>(kParkFnId), nullptr, &log, &execPark},
                  {static_cast<uint32_t>(kSettleThenFailFnId), nullptr, &log, &execSettleThenFail},
                  {static_cast<uint32_t>(kUnbindFnId), &execUnbindFn, nullptr}},
        surface(makeSurface()), scheduler(image, surface, arena, wendoo::test::kDeviceProfileCaps),
        runtime(image, scheduler, surface) {
    log.heap = &heap;
    log.roots = &scheduler;
  }

  RuntimeSurface makeSurface() {
    RuntimeSurface made{&ctx, {actions.data(), actions.size()}, &observer, &heap};
    made.hostFunctions = {functions.data(), functions.size()};
    return made;
  }

  void think() {
    time += 16;
    REQUIRE(runtime.think(time).isOk());
  }

  std::vector<uint8_t> imageStorage = std::vector<uint8_t>(16 * 1024);
  std::vector<uint8_t> arenaStorage = std::vector<uint8_t>(16 * 1024);
  RegionArena arena{Span<uint8_t>(arenaStorage.data(), arenaStorage.size())};
  HostLog log;
  FaultRecorder observer;
  ExecutionContext ctx;
  ProgramImage image;
  ManagedHeap heap;
  std::vector<HostActionBinding> actions;
  std::vector<TargetHostFuncBinding> functions;
  RuntimeSurface surface;
  FiberScheduler scheduler;
  BrainRuntime runtime;
  float time = 0;
};

/** One page whose root rule places bytecode action 0 at call site 0; its body is function 1. */
void placeActionOnce(ProgramBuilder& b, bool isAsync = false) {
  b.poolString("page-id").valueNil();
  b.beginFunction().instr(isAsync ? Op::ACTION_CALL_ASYNC : Op::ACTION_CALL, 0, 0, 0);
  if (isAsync) {
    b.instr(Op::AWAIT);
  }
  b.instr(Op::RET);
  b.ruleFunc(0).bytecodeAction(1);
  b.beginPage(0).pageRoot(0).pageBytecodeCallSite(0, 0);
}

/** {@link placeActionOnce} with a body that calls host action `actionId` once. */
void placeHostActionInBody(ProgramBuilder& b, int32_t actionId) {
  placeActionOnce(b);
  b.beginFunction().instr(Op::HOST_ACTION_CALL, actionId, 0, 1).instr(Op::RET);
}

} // namespace

TEST_CASE("each placement of a bytecode action keeps its own state for a call in its body") {
  ProgramBuilder b;
  b.poolString("page-id").valueBool(true);
  // The rule places action 0 at call site 0, then at call site 1 in a loop that
  // runs twice.
  b.beginFunction(0, 1)
      .instr(Op::ACTION_CALL, 0, 0, 0)
      .instr(Op::POP)
      .instr(Op::ACTION_CALL, 0, 0, 1)
      .instr(Op::POP)
      .instr(Op::LOAD_LOCAL, 0)
      .instr(Op::JMP_IF_TRUE, 4)
      .instr(Op::PUSH_CONST_VAL, 0)
      .instr(Op::STORE_LOCAL, 0)
      .instr(Op::JMP, -6)
      .instr(Op::PUSH_CONST_VAL, 0)
      .instr(Op::RET);
  b.beginFunction().instr(Op::HOST_ACTION_CALL, kCountActionId, 0, 2).instr(Op::RET);
  b.ruleFunc(0).bytecodeAction(1);
  b.beginPage(0).pageRoot(0).pageBytecodeCallSite(0, 0).pageBytecodeCallSite(1, 0);
  Brain brain(b);
  REQUIRE(brain.runtime.startup().isOk());
  brain.think();

  // Three call sites in the program: 3 * (0 + 1) + 2 and 3 * (1 + 1) + 2.
  REQUIRE(brain.log.counts.size() == 3);
  CHECK(brain.log.counts[0].callSiteId == 5);
  CHECK(brain.log.counts[0].count == 1.0f);
  CHECK(brain.log.counts[1].callSiteId == 8);
  CHECK(brain.log.counts[1].count == 1.0f);
  CHECK(brain.log.counts[2].callSiteId == 8);
  CHECK(brain.log.counts[2].count == 2.0f);
}

TEST_CASE("a call in a function the body calls, or in its page-entered hook, derives its site") {
  ProgramBuilder b;
  b.poolString("page-id");
  b.beginFunction().instr(Op::ACTION_CALL, 0, 0, 0).instr(Op::RET);
  // Function 1 is the body, 2 a function it calls, 3 the page-entered hook.
  b.beginFunction().instr(Op::CALL, 2, 0).instr(Op::RET);
  b.beginFunction().instr(Op::HOST_CALL, kCountFnId, 0, 1).instr(Op::RET);
  b.beginFunction().instr(Op::HOST_CALL, kCountFnId, 0, 2).instr(Op::RET);
  b.ruleFunc(0).bytecodeAction(1, 3);
  b.beginPage(0).pageRoot(0).pageBytecodeCallSite(0, 0);
  Brain brain(b);
  REQUIRE(brain.runtime.startup().isOk());
  brain.think();

  REQUIRE(brain.log.counts.size() == 2);
  CHECK(brain.log.counts[0].callSiteId == 5);
  CHECK(brain.log.counts[1].callSiteId == 4);
  CHECK(brain.ctx.currentCallSiteId == kNoCallSiteId);
}

TEST_CASE("the call site of a call two bodies deep is the derivation applied twice") {
  ProgramBuilder b;
  b.poolString("page-id");
  b.beginFunction().instr(Op::ACTION_CALL, 0, 0, 0).instr(Op::RET);
  b.beginFunction().instr(Op::ACTION_CALL, 1, 0, 1).instr(Op::RET);
  b.beginFunction().instr(Op::HOST_CALL, kCountFnId, 0, 2).instr(Op::RET);
  b.ruleFunc(0).bytecodeAction(1).bytecodeAction(2);
  b.beginPage(0).pageRoot(0).pageBytecodeCallSite(0, 0);
  Brain brain(b);
  REQUIRE(brain.runtime.startup().isOk());
  brain.think();

  constexpr uint32_t kProgramCallSites = 3;
  constexpr uint32_t kInnerBody = kProgramCallSites * (0 + 1) + 1;
  REQUIRE(brain.log.counts.size() == 1);
  CHECK(brain.log.counts[0].callSiteId == kProgramCallSites * (kInnerBody + 1) + 2);
  REQUIRE(brain.observer.bodyCallSites.size() == 2);
  CHECK(brain.observer.bodyCallSites[0] == kInnerBody);
  CHECK(brain.observer.bodyCallSites[1] == 0);
}

TEST_CASE("a derived call site past 32 bits faults StackOverflow and runs no host body") {
  ProgramBuilder b;
  placeHostActionInBody(b, kCountActionId);
  Brain brain(b);
  REQUIRE(brain.runtime.startup().isOk());

  SUBCASE("one past the largest id") { brain.ctx.programCallSiteCount = 0xffffffffu; }
  SUBCASE("the no-call-site sentinel") { brain.ctx.programCallSiteCount = kNoCallSiteId - 1; }
  brain.think();
  REQUIRE(brain.observer.faults.size() == 1);
  CHECK(brain.observer.faults[0] == ErrorCode::StackOverflow);
  CHECK(brain.log.counts.empty());
}

TEST_CASE("a body call that keeps no state takes no region bytes, and a first write does") {
  SUBCASE("no state kept") {
    ProgramBuilder b;
    placeHostActionInBody(b, kStatelessActionId);
    Brain brain(b);
    REQUIRE(brain.runtime.startup().isOk());
    // The first think grows no region the second does not reuse.
    brain.think();
    const size_t used = brain.arena.bytesUsed();
    brain.think();
    CHECK(brain.arena.bytesUsed() == used);
    CHECK(brain.ctx.callSiteRecords->find(3) == nullptr);
  }

  SUBCASE("a write, a second write, and a write after a reset") {
    ProgramBuilder b;
    placeHostActionInBody(b, kStatelessActionId);
    Brain brain(b);
    REQUIRE(brain.runtime.startup().isOk());
    ExecutionContext& ctx = brain.ctx;
    constexpr uint32_t kBodyCallSite = 3;
    ctx.currentCallSiteId = kBodyCallSite;
    const size_t before = brain.arena.bytesUsed();
    CHECK(ctx.setCallSiteState(Value::number(1.0f)));
    const size_t written = brain.arena.bytesUsed();
    CHECK(written > before);
    CHECK(ctx.setCallSiteState(Value::number(2.0f)));
    CHECK(ctx.callSiteState().asNumber() == 2.0f);
    CHECK(brain.arena.bytesUsed() == written);

    ctx.resetCallSite(kBodyCallSite);
    CHECK_FALSE(ctx.hasCallSiteState());
    CHECK(ctx.setCallSiteState(Value::number(3.0f)));
    CHECK(ctx.callSiteState().asNumber() == 3.0f);
    CHECK(brain.arena.bytesUsed() == written);
  }
}

TEST_CASE("callsite variables of an action placed inside a body persist in a sparse record") {
  ProgramBuilder b;
  b.poolString("page-id").number(6.0f);
  // Action 1, placed in the body of action 0, returns its variable's old value
  // and stores 6 in it.
  b.beginFunction().instr(Op::ACTION_CALL, 0, 0, 0).instr(Op::RET);
  b.beginFunction().instr(Op::ACTION_CALL, 1, 0, 1).instr(Op::RET);
  b.beginFunction()
      .instr(Op::LOAD_CALLSITE_VAR, 1)
      .instr(Op::PUSH_CONST_NUM, 0)
      .instr(Op::STORE_CALLSITE_VAR, 1)
      .instr(Op::RET);
  b.ruleFunc(0).bytecodeAction(1).bytecodeAction(2);
  b.beginPage(0).pageRoot(0).pageBytecodeCallSite(0, 0);
  Brain brain(b);
  REQUIRE(brain.runtime.startup().isOk());
  constexpr uint32_t kInnerBody = 2 * (0 + 1) + 1;
  CHECK(brain.ctx.callSiteSlot(kInnerBody, 1).isNil());
  brain.think();
  CHECK(brain.observer.faults.empty());
  CHECK(brain.ctx.callSiteSlot(kInnerBody, 1).asNumber() == 6.0f);
  CHECK(brain.ctx.callSiteSlot(kInnerBody, 0).isNil());
  CHECK(brain.ctx.callSiteSlot(0, 1).isNil());

  const size_t used = brain.arena.bytesUsed();
  brain.ctx.resetCallSite(kInnerBody);
  CHECK(brain.ctx.callSiteSlot(kInnerBody, 1).isNil());
  brain.think();
  CHECK(brain.ctx.callSiteSlot(kInnerBody, 1).asNumber() == 6.0f);
  CHECK(brain.arena.bytesUsed() == used);
}

TEST_CASE("a first state write in a body with the region full faults StackOverflow") {
  ProgramBuilder b;
  placeHostActionInBody(b, kCountActionId);
  Brain brain(b);
  REQUIRE(brain.runtime.startup().isOk());
  REQUIRE(brain.arena.allocateBytes(brain.arena.bytesRemaining(), 1) != nullptr);
  brain.think();

  REQUIRE(brain.observer.faults.size() == 1);
  CHECK(brain.observer.faults[0] == ErrorCode::StackOverflow);
  // The body itself ran to its end.
  CHECK(brain.log.counts.size() == 1);
}

TEST_CASE("a value held only in a body call's host state survives a collection") {
  ProgramBuilder b;
  placeHostActionInBody(b, kKeepListActionId);
  Brain brain(b);
  REQUIRE(brain.runtime.startup().isOk());
  // Every think ends in a collection.
  brain.think();
  REQUIRE(brain.observer.faults.empty());
  brain.heap.collect(brain.scheduler);
  CHECK(brain.heap.liveListCount() == 1);
  brain.ctx.currentCallSiteId = 3;
  REQUIRE(brain.ctx.callSiteState().isList());
  CHECK(brain.heap.listGet(brain.heap.list(brain.ctx.callSiteState()), 0).asNumber() == 9.0f);

  brain.ctx.resetCallSite(3);
  brain.heap.collect(brain.scheduler);
  CHECK(brain.heap.liveListCount() == 0);
}

TEST_CASE("call-site state accessed with no call site bound faults ScriptError") {
  ProgramBuilder b;
  b.poolString("page-id");
  SUBCASE("in a host function") {
    b.beginFunction().instr(Op::HOST_CALL, kUnbindFnId, 0, 0).instr(Op::RET);
  }
  SUBCASE("in a host action") {
    b.beginFunction().instr(Op::HOST_ACTION_CALL, kUnbindActionId, 0, 0).instr(Op::RET);
  }
  b.ruleFunc(0);
  b.beginPage(0).pageRoot(0).pageHostCallSite(0, kUnbindActionId);
  Brain brain(b);
  REQUIRE(brain.runtime.startup().isOk());
  brain.ctx.currentCallSiteId = 0;
  REQUIRE(brain.ctx.setCallSiteState(Value::number(1.0f)));
  const size_t used = brain.arena.bytesUsed();
  brain.think();

  REQUIRE(brain.observer.faults.size() == 1);
  CHECK(brain.observer.faults[0] == ErrorCode::ScriptError);
  CHECK(brain.arena.bytesUsed() == used);
  CHECK(brain.ctx.callSiteRecords->find(kNoCallSiteId) == nullptr);
  brain.ctx.currentCallSiteId = 0;
  CHECK(brain.ctx.callSiteState().asNumber() == 1.0f);
}

TEST_CASE("leaving or restarting a page, or shutdown, cancels a parked async action body") {
  ProgramBuilder b;
  placeActionOnce(b, true);
  b.beginFunction()
      .instr(Op::HOST_CALL_ASYNC, kParkFnId, 0, 1)
      .instr(Op::AWAIT)
      .instr(Op::POP)
      .instr(Op::HOST_CALL, kCountFnId, 0, 2)
      .instr(Op::RET);
  b.poolString("page-1").beginPage(1);
  Brain brain(b);
  REQUIRE(brain.runtime.startup().isOk());
  brain.think();
  brain.think();
  REQUIRE(brain.log.asyncCalls == 1);
  // The body's result handle, then the handle the body awaits.
  constexpr uint32_t kBodyHandle = 1;
  constexpr uint32_t kParkedHandle = 2;
  // Async action bodies take ids from the top of the inline id space.
  constexpr uint32_t kBodyFiber = 0xffffffffu;
  HandleTable& handles = brain.scheduler.handles();
  REQUIRE(brain.scheduler.fiber(kBodyFiber) != nullptr);
  REQUIRE(brain.scheduler.fiber(kBodyFiber)->state == wendoo::FiberState::Waiting);
  REQUIRE(handles.get(kBodyHandle)->state == wendoo::HandleState::Pending);

  SUBCASE("a page change") {
    brain.runtime.requestPageChange(1);
    CHECK(brain.scheduler.fiber(kBodyFiber)->state == wendoo::FiberState::Cancelled);
    CHECK(handles.get(kBodyHandle)->state == wendoo::HandleState::Cancelled);
  }
  SUBCASE("a page restart") {
    brain.runtime.requestPageRestart();
    CHECK(brain.scheduler.fiber(kBodyFiber)->state == wendoo::FiberState::Cancelled);
    CHECK(handles.get(kBodyHandle)->state == wendoo::HandleState::Cancelled);
  }
  SUBCASE("shutdown") {
    REQUIRE(brain.runtime.shutdown().isOk());
    CHECK(brain.scheduler.fiber(kBodyFiber)->state == wendoo::FiberState::Cancelled);
    CHECK(handles.size() == 0);
  }

  // The parked call settling later does not bring the body back.
  handles.resolve(kParkedHandle, kNilValue);
  brain.think();
  brain.think();
  CHECK(brain.log.counts.empty());
}

TEST_CASE("an async dispatch with no stack room for its handle faults before its body runs") {
  ProgramBuilder b;
  b.valueNil();
  b.beginFunction()
      .instr(Op::PUSH_CONST_VAL, 0)
      .instr(Op::PUSH_CONST_VAL, 0)
      .instr(Op::HOST_CALL_ASYNC, kParkFnId, 0, 0)
      .instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  HostLog log;
  const TargetHostFuncBinding functions[1] = {
      {static_cast<uint32_t>(kParkFnId), nullptr, &log, &execPark}};
  std::vector<uint8_t> handleStorage(1024);
  RegionArena handleArena(Span<uint8_t>(handleStorage.data(), handleStorage.size()));
  HandleTable handles(handleArena, 2);
  ExecutionContext ctx;
  RuntimeSurface surface{&ctx, {}, nullptr};
  surface.handles = &handles;
  surface.hostFunctions = {functions, 1};

  Machine machine(2);
  const RunResult result = runProgram(machine, image, {}, 10, surface);
  REQUIRE(result.status == RunStatus::Fault);
  CHECK(result.error == ErrorCode::StackOverflow);
  CHECK(log.asyncCalls == 0);
  CHECK(handles.size() == 0);
}

TEST_CASE("an async body that settles its handle and then fails leaves nothing queued") {
  ProgramBuilder b;
  b.beginFunction().instr(Op::HOST_CALL_ASYNC, kSettleThenFailFnId, 0, 0).instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  HostLog log;
  const TargetHostFuncBinding functions[1] = {
      {static_cast<uint32_t>(kSettleThenFailFnId), nullptr, &log, &execSettleThenFail}};
  std::vector<uint8_t> handleStorage(1024);
  RegionArena handleArena(Span<uint8_t>(handleStorage.data(), handleStorage.size()));
  HandleTable handles(handleArena, 4);
  // A settled handle on each side of the failing dispatch's in the queue.
  const uint32_t first = handles.createPending();
  handles.resolve(first, kNilValue);
  ExecutionContext ctx;
  RuntimeSurface surface{&ctx, {}, nullptr};
  surface.handles = &handles;
  surface.hostFunctions = {functions, 1};

  Machine machine;
  const RunResult result = runProgram(machine, image, {}, 10, surface);
  REQUIRE(result.status == RunStatus::Fault);
  CHECK(result.error == ErrorCode::ScriptError);
  CHECK(log.asyncCalls == 1);
  CHECK(handles.size() == 1);
  const uint32_t last = handles.createPending();
  handles.resolve(last, kNilValue);

  wendoo::Handle* popped = handles.popCompleted();
  REQUIRE(popped != nullptr);
  CHECK(popped->id == first);
  popped = handles.popCompleted();
  REQUIRE(popped != nullptr);
  CHECK(popped->id == last);
  CHECK(handles.popCompleted() == nullptr);
}

TEST_CASE("GET_FIELD reads the clock off the device Context") {
  const std::pair<const char*, float> cases[] = {{"time", 48.0f}, {"dt", 16.0f}, {"tick", 3.0f}};
  for (const auto& fieldCase : cases) {
    CAPTURE(fieldCase.first);
    ProgramBuilder b;
    b.poolString(fieldCase.first).atomType(wendoo::CoreTypeAtomId::Context);
    b.beginFunction(1)
        .instr(Op::LOAD_LOCAL, 0)
        .instr(Op::PUSH_CONST_STR, 0)
        .instr(Op::GET_FIELD)
        .instr(Op::RET);
    std::vector<uint8_t> storage(16 * 1024);
    const ProgramImage image = b.build(storage);

    std::vector<uint8_t> heapStorage(1024);
    RegionArena arena(Span<uint8_t>(heapStorage.data(), heapStorage.size()));
    ManagedHeap heap(arena, &image);
    wendoo::TypeRegistry types(image);
    const auto nativeStructs = wendoo::makeMicroBitV2NativeStructBindings(types);
    types.setNativeStructBindings({nativeStructs.data(), nativeStructs.size()});
    types.setRegisteredStructFields({wendoo::kMicroBitV2RegisteredStructFields.data(),
                                     wendoo::kMicroBitV2RegisteredStructFields.size()});
    ExecutionContext ctx;
    ctx.time = 48;
    ctx.dt = 16;
    ctx.currentTick = 3;
    RuntimeSurface surface{&ctx, {}, nullptr, &heap};
    surface.types = &types;

    const Value context = Value::structValue(0, wendoo::kNativeStructSingleton);
    Machine machine;
    const RunResult result = runProgram(machine, image, {&context, 1}, 10, surface);
    REQUIRE(result.status == RunStatus::Done);
    REQUIRE(result.result.isNumber());
    CHECK(result.result.asNumber() == fieldCase.second);
  }
}
