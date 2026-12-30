#include "doctest/doctest.h"

#include "core/runtime/brain-runtime.h"
#include "core/runtime/core-func-id.h"
#include "core/runtime/execution-context.h"
#include "core/runtime/fiber-scheduler.h"
#include "core/runtime/handle-table.h"
#include "core/runtime/host-function.h"
#include "core/runtime/value.h"
#include "core/runtime/vm.h"
#include "vm-harness.h"

#include <cstdint>
#include <vector>

using wendoo::AsyncHandle;
using wendoo::BrainRuntime;
using wendoo::DeviceProfileCaps;
using wendoo::ErrorCode;
using wendoo::ExecutionContext;
using wendoo::FiberScheduler;
using wendoo::HandleState;
using wendoo::HandleTable;
using wendoo::kNilValue;
using wendoo::kNoCallSiteId;
using wendoo::kNoHandleId;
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

namespace {

constexpr int32_t kStartFnId = static_cast<int32_t>(wendoo::TARGET_FUNC_ID_BASE);
constexpr int32_t kFailFnId = kStartFnId + 1;
constexpr int32_t kSyncFnId = kStartFnId + 2;
constexpr int32_t kUnregisteredFnId = kStartFnId + 3;

/** Call-site operands of the test programs: the action call's and the detached call's. */
constexpr int32_t kActionSite = 2;
constexpr int32_t kDetachedSite = 5;
/** Call-site count of a program whose largest call-site operand is `kDetachedSite`. */
constexpr uint32_t kSiteCount = static_cast<uint32_t>(kDetachedSite) + 1;

/** Handles the filled table of a {@link DetachedRun} holds. */
constexpr uint32_t kMaxHandles = 8;

/** One call of an async body: its arguments, its handle, and the call site bound for it. */
struct BodyCall {
  std::vector<float> args;
  AsyncHandle handle;
  uint32_t callSiteId;
};

void settleEveryWay(const AsyncHandle& handle) {
  handle.resolve(Value::number(1.0f));
  handle.reject(ErrorCode::HostError);
  handle.cancel();
}

/** Logs the call and settles its handle in every way before returning. */
Status execStart(void* hostData, ExecutionContext& ctx, Span<const Value> args,
                 AsyncHandle handle) {
  BodyCall call{{}, handle, ctx.currentCallSiteId};
  for (size_t i = 0; i < args.size(); i++) {
    call.args.push_back(args[i].asNumber());
  }
  static_cast<std::vector<BodyCall>*>(hostData)->push_back(call);
  settleEveryWay(handle);
  return Status::ok();
}

/** Logs the call as `execStart` does and fails. */
Status execFail(void* hostData, ExecutionContext& ctx, Span<const Value> args, AsyncHandle handle) {
  static_cast<void>(execStart(hostData, ctx, args, handle));
  return Status::fail(ErrorCode::ScriptError);
}

Status execSync(void*, ExecutionContext&, Span<const Value>, Value& result) {
  result = kNilValue;
  return Status::ok();
}

/** Runs function 0 of a program over a handle table filled to its cap. */
struct DetachedRun {
  std::vector<BodyCall> calls;
  std::vector<uint8_t> handleStorage = std::vector<uint8_t>(4096);
  RegionArena handleArena{Span<uint8_t>(handleStorage.data(), handleStorage.size())};
  HandleTable handles{handleArena, kMaxHandles};
  std::vector<uint32_t> live;
  TargetHostFuncBinding functions[3] = {
      {static_cast<uint32_t>(kStartFnId), nullptr, &calls, &execStart},
      {static_cast<uint32_t>(kFailFnId), nullptr, &calls, &execFail},
      {static_cast<uint32_t>(kSyncFnId), &execSync, nullptr},
  };
  ExecutionContext ctx;
  RuntimeSurface surface{&ctx, {}, nullptr};

  DetachedRun() {
    for (uint32_t i = 0; i < kMaxHandles; i++) {
      live.push_back(handles.createPending());
    }
    REQUIRE_FALSE(handles.hasCapacity());
    ctx.programCallSiteCount = kSiteCount;
    surface.handles = &handles;
    surface.hostFunctions = {functions, 3};
  }

  RunResult run(ProgramBuilder& b, uint32_t stackLimit = 16) {
    std::vector<uint8_t> storage(16 * 1024);
    const ProgramImage image = b.build(storage);
    Machine machine(stackLimit);
    return runProgram(machine, image, {}, 50, surface);
  }

  /** Checks that the table holds exactly the handles it was filled with, none settled. */
  void checkTableUntouched() {
    CHECK(handles.size() == kMaxHandles);
    CHECK(handles.cappedSize() == kMaxHandles);
    for (const uint32_t id : live) {
      REQUIRE(handles.get(id) != nullptr);
      CHECK(handles.get(id)->state == HandleState::Pending);
    }
    CHECK(handles.popCompleted() == nullptr);
  }
};

/** Opens a function that pushes 9, 5 and 7, starts `fnId` with `argc` arguments, and returns. */
ProgramBuilder& detachedBody(ProgramBuilder& b, int32_t fnId, int32_t argc) {
  return b.beginFunction()
      .instr(Op::PUSH_CONST_NUM, 0)
      .instr(Op::PUSH_CONST_NUM, 1)
      .instr(Op::PUSH_CONST_NUM, 2)
      .instr(Op::HOST_CALL_DETACHED, fnId, argc, kDetachedSite)
      .instr(Op::RET);
}

ProgramBuilder& pushedNumbers(ProgramBuilder& b) { return b.number(9).number(5).number(7); }

} // namespace

TEST_CASE("HOST_CALL_DETACHED runs in a synchronous action frame over a full handle table") {
  ProgramBuilder b;
  pushedNumbers(b);
  b.beginFunction().instr(Op::ACTION_CALL, 0, 0, kActionSite).instr(Op::RET);
  detachedBody(b, kStartFnId, 2);
  b.bytecodeAction(1);

  DetachedRun env;
  const RunResult result = env.run(b);

  // The arguments are popped and nothing is pushed: the action returns the value below them.
  REQUIRE(result.status == RunStatus::Done);
  CHECK(result.result.asNumber() == 9.0f);
  REQUIRE(env.calls.size() == 1);
  CHECK(env.calls[0].args == std::vector<float>{5.0f, 7.0f});
  CHECK(env.calls[0].callSiteId == kSiteCount * (kActionSite + 1) + kDetachedSite);
  CHECK(env.calls[0].handle.id == kNoHandleId);
  env.checkTableUntouched();

  // A later settle reaches neither the handles live at the call nor one allocated after it.
  env.handles.deleteHandle(env.live[0]);
  env.live[0] = env.handles.createPending();
  settleEveryWay(env.calls[0].handle);
  env.checkTableUntouched();
}

TEST_CASE("HOST_CALL_ASYNC in a synchronous action frame faults before its body runs") {
  ProgramBuilder b;
  b.beginFunction().instr(Op::ACTION_CALL, 0, 0, kActionSite).instr(Op::RET);
  b.beginFunction().instr(Op::HOST_CALL_ASYNC, kStartFnId, 0, kDetachedSite).instr(Op::RET);
  b.bytecodeAction(1);

  DetachedRun env;
  const RunResult result = env.run(b);
  REQUIRE(result.status == RunStatus::Fault);
  CHECK(result.error == ErrorCode::ScriptError);
  CHECK(env.calls.empty());
}

TEST_CASE("HOST_CALL_DETACHED needs no handle table, and its body can settle without one") {
  ProgramBuilder b;
  detachedBody(pushedNumbers(b), kStartFnId, 2);

  DetachedRun env;
  env.surface.handles = nullptr;
  const RunResult result = env.run(b);
  REQUIRE(result.status == RunStatus::Done);
  CHECK(result.result.asNumber() == 9.0f);
  REQUIRE(env.calls.size() == 1);
  CHECK(env.calls[0].callSiteId == static_cast<uint32_t>(kDetachedSite));
}

TEST_CASE("HOST_CALL_DETACHED of no argument runs over an operand stack at its cap") {
  ProgramBuilder b;
  detachedBody(pushedNumbers(b), kStartFnId, 0);

  DetachedRun env;
  const RunResult result = env.run(b, 3);
  REQUIRE(result.status == RunStatus::Done);
  CHECK(result.result.asNumber() == 7.0f);
  CHECK(env.calls.size() == 1);
}

TEST_CASE("HOST_CALL_DETACHED faults as HOST_CALL_ASYNC does and leaves the handle table alone") {
  int32_t fnId = kStartFnId;
  int32_t argc = 0;
  ErrorCode expected = ErrorCode::ScriptError;
  size_t bodyCalls = 0;
  SUBCASE("an id of a synchronous function") { fnId = kSyncFnId; }
  SUBCASE("an id of no function") { fnId = kUnregisteredFnId; }
  SUBCASE("fewer values on the stack than arguments") {
    argc = 4;
    expected = ErrorCode::StackUnderflow;
  }
  SUBCASE("a body that fails") {
    fnId = kFailFnId;
    bodyCalls = 1;
  }

  ProgramBuilder b;
  detachedBody(pushedNumbers(b), fnId, argc);
  DetachedRun env;
  const RunResult result = env.run(b);
  REQUIRE(result.status == RunStatus::Fault);
  CHECK(result.error == expected);
  CHECK(result.site.pc == 3);
  CHECK(env.calls.size() == bodyCalls);
  env.checkTableUntouched();
}

TEST_CASE("HOST_CALL_DETACHED runs in a page hook on a host whose handle cap is 0") {
  ProgramBuilder b;
  pushedNumbers(b).poolString("page-0");
  b.beginFunction().instr(Op::PUSH_CONST_NUM, 0).instr(Op::RET); // 0: action body
  detachedBody(b, kStartFnId, 2);                                // 1: page-entered hook
  b.bytecodeAction(0, 1);
  b.beginPage(0).pageBytecodeCallSite(static_cast<uint32_t>(kActionSite), 0);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  DetachedRun env;
  DeviceProfileCaps caps = wendoo::test::kDeviceProfileCaps;
  caps.maxHandles = 0;
  std::vector<uint8_t> arenaStorage(32 * 1024);
  RegionArena arena(Span<uint8_t>(arenaStorage.data(), arenaStorage.size()));
  FiberScheduler scheduler(image, env.surface, arena, caps);
  BrainRuntime brain(image, scheduler, env.surface);
  REQUIRE(brain.startup().isOk());

  REQUIRE(env.calls.size() == 1);
  // The program's one call instruction is the detached call, so its operand sets the count.
  CHECK(env.calls[0].callSiteId == kSiteCount * (kActionSite + 1) + kDetachedSite);
  CHECK(scheduler.handles().size() == 0);
}
