#include "doctest/doctest.h"

#include "core/runtime/bytecode.h"
#include "core/runtime/core-func-id.h"
#include "core/runtime/core-host-functions.h"
#include "core/runtime/core-type-atom-id.h"
#include "core/runtime/execution-context.h"
#include "core/runtime/execution-state.h"
#include "core/runtime/managed-heap.h"
#include "core/runtime/program.h"
#include "core/runtime/region-arena.h"
#include "core/runtime/type-registry.h"
#include "core/runtime/value.h"
#include "core/runtime/vm.h"
#include "core/runtime/when-result.h"
#include "hostkit/observable-trace.h"
#include "string-sink.h"
#include "vm-harness.h"

#include <array>
#include <cstdint>
#include <iterator>
#include <limits>
#include <string>
#include <utility>
#include <vector>

using wendoo::CoreTypeAtomId;
using wendoo::ErrorCode;
using wendoo::ExecutionState;
using wendoo::Frame;
using wendoo::FunctionBytecode;
using wendoo::Instr;
using wendoo::isTruthy;
using wendoo::kFalseValue;
using wendoo::kNilValue;
using wendoo::kNoCaptures;
using wendoo::kNoFuncId;
using wendoo::kNoTypeIdx;
using wendoo::kOperandSchema;
using wendoo::kTrueValue;
using wendoo::Op;
using wendoo::OperandEncoding;
using wendoo::operandSchemaFor;
using wendoo::OperandSpec;
using wendoo::OpOperandSchema;
using wendoo::ProgramImage;
using wendoo::RegionArena;
using wendoo::runExecution;
using wendoo::RunResult;
using wendoo::RunStatus;
using wendoo::Span;
using wendoo::startExecution;
using wendoo::Status;
using wendoo::Value;
using wendoo::ValueTag;
using wendoo::test::kDeviceProfileCaps;

namespace {

/** True for the opcodes the dispatch loop implements. */
bool isImplementedOp(Op op) {
  switch (op) {
  case Op::PUSH_CONST_VAL:
  case Op::POP:
  case Op::DUP:
  case Op::SWAP:
  case Op::PUSH_CONST_NUM:
  case Op::PUSH_CONST_STR:
  case Op::STACK_SET_REL:
  case Op::JMP:
  case Op::JMP_IF_FALSE:
  case Op::JMP_IF_TRUE:
  case Op::RET:
  case Op::SPAWN_RULE:
  case Op::WHEN_START:
  case Op::WHEN_END:
  case Op::WHEN_END_PRESENT:
  case Op::WHEN_END_CHAIN:
  case Op::WHEN_END_PRESENT_CHAIN:
  case Op::DO_START:
  case Op::DO_END:
  case Op::LOAD_LOCAL:
  case Op::STORE_LOCAL:
  case Op::LOAD_VAR_SLOT:
  case Op::STORE_VAR_SLOT:
  case Op::LOAD_SYSTEM_VAR:
  case Op::STORE_SYSTEM_VAR:
  case Op::CALL:
  case Op::HOST_CALL:
  case Op::ACTION_CALL:
  case Op::HOST_ACTION_CALL:
  case Op::LOAD_CALLSITE_VAR:
  case Op::STORE_CALLSITE_VAR:
  case Op::STRUCT_NEW:
  case Op::STRUCT_COPY_EXCEPT:
  case Op::STRUCT_SET_FIELD:
  case Op::STRUCT_DEEP_COPY:
  case Op::GET_FIELD:
  case Op::SET_FIELD:
  case Op::INSTANCE_OF:
  case Op::CALL_INDIRECT:
  case Op::CALL_INDIRECT_ARGS:
  case Op::CALL_MEMBER_ARGS:
  case Op::MAKE_CLOSURE:
  case Op::LOAD_CAPTURE:
  case Op::LIST_NEW:
  case Op::LIST_PUSH:
  case Op::LIST_GET:
  case Op::LIST_SET:
  case Op::LIST_LEN:
  case Op::LIST_POP:
  case Op::LIST_SHIFT:
  case Op::LIST_REMOVE:
  case Op::LIST_INSERT:
  case Op::LIST_SWAP:
  case Op::MAP_NEW:
  case Op::MAP_SET:
  case Op::MAP_GET:
  case Op::MAP_HAS:
  case Op::MAP_DELETE:
  case Op::TYPE_CHECK:
  case Op::YIELD:
  case Op::TRY:
  case Op::END_TRY:
  case Op::THROW:
  case Op::HOST_CALL_ASYNC:
  case Op::HOST_CALL_DETACHED:
  case Op::HOST_ACTION_CALL_ASYNC:
  case Op::ACTION_CALL_ASYNC:
  case Op::AWAIT:
    return true;
  default:
    return false;
  }
}

} // namespace

TEST_CASE("PUSH_CONST_VAL pushes every inline constant kind") {
  ProgramBuilder b;
  b.poolString("hi");
  b.atomType(CoreTypeAtomId::Number);
  b.valueNil().valueVoid().valueUnknown().valueBool(true).valueNumber(2.5f);
  b.valueString(0).valueEnum(0, 2).valueFunction(1);
  const uint32_t kinds = 8;
  for (uint32_t k = 0; k < kinds; k++) {
    b.beginFunction().instr(Op::PUSH_CONST_VAL, static_cast<int32_t>(k)).instr(Op::RET);
  }
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  const auto resultOf = [&](uint32_t funcId) {
    Machine machine;
    REQUIRE(startExecution(machine.state, image, funcId, {}).isOk());
    machine.state.budget = 10;
    const RunResult result = runExecution(machine.state, image);
    REQUIRE(result.status == RunStatus::Done);
    return result.result;
  };

  CHECK(resultOf(0).tag() == ValueTag::Nil);
  CHECK(resultOf(1).tag() == ValueTag::Void);
  CHECK(resultOf(2).tag() == ValueTag::Unknown);
  CHECK(resultOf(3).asBoolean());
  CHECK(resultOf(4).asNumber() == 2.5f);
  const Value str = resultOf(5);
  CHECK(str.tag() == ValueTag::String);
  CHECK(str.borrowedStringIndex() == 0);
  const Value enumValue = resultOf(6);
  CHECK(enumValue.tag() == ValueTag::Enum);
  CHECK(enumValue.typeId() == 0);
  CHECK(enumValue.enumOrdinal() == 2);
  const Value fn = resultOf(7);
  CHECK(fn.tag() == ValueTag::Function);
  CHECK(fn.functionId() == 1);
  CHECK(fn.functionCaptures() == kNoCaptures);
}

TEST_CASE("PUSH_CONST_VAL of a container constant faults ScriptError") {
  ProgramBuilder b;
  b.atomType(CoreTypeAtomId::Number).listType(0);
  b.valueEmptyList(1);
  b.beginFunction().instr(Op::PUSH_CONST_VAL, 0).instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  Machine machine;
  const RunResult result = runProgram(machine, image);
  REQUIRE(result.status == RunStatus::Fault);
  CHECK(result.error == ErrorCode::ScriptError);
  CHECK(result.site.funcId == 0);
  CHECK(result.site.pc == 0);
}

TEST_CASE("PUSH_CONST_NUM and PUSH_CONST_STR push their pools' entries") {
  ProgramBuilder b;
  b.poolString("abc");
  b.number(-7.25f);
  b.beginFunction().instr(Op::PUSH_CONST_NUM, 0).instr(Op::RET);
  b.beginFunction().instr(Op::PUSH_CONST_STR, 0).instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  Machine numbers;
  REQUIRE(startExecution(numbers.state, image, 0, {}).isOk());
  numbers.state.budget = 10;
  const RunResult numberResult = runExecution(numbers.state, image);
  REQUIRE(numberResult.status == RunStatus::Done);
  CHECK(numberResult.result.asNumber() == -7.25f);

  Machine strings;
  REQUIRE(startExecution(strings.state, image, 1, {}).isOk());
  strings.state.budget = 10;
  const RunResult stringResult = runExecution(strings.state, image);
  REQUIRE(stringResult.status == RunStatus::Done);
  CHECK(stringResult.result.tag() == ValueTag::String);
  CHECK(stringResult.result.borrowedStringIndex() == 0);
}

TEST_CASE("each PUSH_CONST_* faults ScriptError on an out-of-range index") {
  const Op pushes[3] = {Op::PUSH_CONST_VAL, Op::PUSH_CONST_NUM, Op::PUSH_CONST_STR};
  for (const Op op : pushes) {
    CAPTURE(static_cast<int>(op));
    ProgramBuilder b;
    b.beginFunction().instr(op, 0).instr(Op::RET);
    std::vector<uint8_t> storage(16 * 1024);
    const ProgramImage image = b.build(storage);

    Machine machine;
    const RunResult result = runProgram(machine, image);
    REQUIRE(result.status == RunStatus::Fault);
    CHECK(result.error == ErrorCode::ScriptError);
    CHECK(result.site.pc == 0);
  }
}

TEST_CASE("POP, DUP, and SWAP rearrange the operand stack") {
  ProgramBuilder b;
  b.number(1.0f).number(2.0f);
  // [1, 2] -> SWAP -> [2, 1] -> POP -> [2] -> RET returns 2.
  b.beginFunction()
      .instr(Op::PUSH_CONST_NUM, 0)
      .instr(Op::PUSH_CONST_NUM, 1)
      .instr(Op::SWAP)
      .instr(Op::POP)
      .instr(Op::RET);
  // [1] -> DUP -> [1, 1] -> POP -> [1] -> RET returns 1.
  b.beginFunction().instr(Op::PUSH_CONST_NUM, 0).instr(Op::DUP).instr(Op::POP).instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  Machine swapped;
  REQUIRE(startExecution(swapped.state, image, 0, {}).isOk());
  swapped.state.budget = 10;
  const RunResult swapResult = runExecution(swapped.state, image);
  REQUIRE(swapResult.status == RunStatus::Done);
  CHECK(swapResult.result.asNumber() == 2.0f);

  Machine duped;
  REQUIRE(startExecution(duped.state, image, 1, {}).isOk());
  duped.state.budget = 10;
  const RunResult dupResult = runExecution(duped.state, image);
  REQUIRE(dupResult.status == RunStatus::Done);
  CHECK(dupResult.result.asNumber() == 1.0f);
}

TEST_CASE("STACK_SET_REL fills an arg buffer below the top of stack") {
  ProgramBuilder b;
  b.number(5.0f).number(7.0f);
  // Build the [nil, nil] buffer, then overwrite slot 0 (offset 1) and slot 1
  // (offset 0) per the calling-convention fill pattern.
  b.valueNil();
  b.beginFunction()
      .instr(Op::PUSH_CONST_VAL, 0)
      .instr(Op::PUSH_CONST_VAL, 0)
      .instr(Op::PUSH_CONST_NUM, 0)
      .instr(Op::STACK_SET_REL, 1)
      .instr(Op::PUSH_CONST_NUM, 1)
      .instr(Op::STACK_SET_REL, 0)
      .instr(Op::SWAP)
      .instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  Machine machine;
  const RunResult result = runProgram(machine, image);
  REQUIRE(result.status == RunStatus::Done);
  // The buffer held [5, 7]; SWAP exposes slot 0, so RET returns 5.
  CHECK(result.result.asNumber() == 5.0f);
  REQUIRE(machine.state.stackDepth == 1);
  CHECK(machine.state.stack[0].asNumber() == 5.0f);
}

TEST_CASE("STACK_SET_REL faults ScriptError when the offset passes the bottom") {
  ProgramBuilder b;
  b.number(1.0f);
  b.beginFunction()
      .instr(Op::PUSH_CONST_NUM, 0)
      .instr(Op::PUSH_CONST_NUM, 0)
      .instr(Op::STACK_SET_REL, 5)
      .instr(Op::RET);
  // With an empty post-pop stack there is no slot to write at any offset.
  b.beginFunction().instr(Op::PUSH_CONST_NUM, 0).instr(Op::STACK_SET_REL, 0).instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  Machine outOfRange;
  REQUIRE(startExecution(outOfRange.state, image, 0, {}).isOk());
  outOfRange.state.budget = 10;
  const RunResult farResult = runExecution(outOfRange.state, image);
  REQUIRE(farResult.status == RunStatus::Fault);
  CHECK(farResult.error == ErrorCode::ScriptError);
  CHECK(farResult.site.pc == 2);

  Machine empty;
  REQUIRE(startExecution(empty.state, image, 1, {}).isOk());
  empty.state.budget = 10;
  const RunResult emptyResult = runExecution(empty.state, image);
  REQUIRE(emptyResult.status == RunStatus::Fault);
  CHECK(emptyResult.error == ErrorCode::ScriptError);
  CHECK(emptyResult.site.pc == 1);
}

TEST_CASE("JMP applies signed relative offsets in both directions") {
  ProgramBuilder b;
  b.number(7.0f);
  // 0: JMP +3 -> 3: JMP -2 -> 1: push 7 -> 2: JMP +2 -> 4: RET.
  b.beginFunction()
      .instr(Op::JMP, 3)
      .instr(Op::PUSH_CONST_NUM, 0)
      .instr(Op::JMP, 2)
      .instr(Op::JMP, -2)
      .instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  Machine machine;
  const RunResult result = runProgram(machine, image);
  REQUIRE(result.status == RunStatus::Done);
  CHECK(result.result.asNumber() == 7.0f);
}

TEST_CASE("conditional jumps branch on the contract truthiness table") {
  // Each function pushes one constant and routes through JMP_IF_FALSE:
  // truthy continues to push 1, falsy jumps to push 0.
  ProgramBuilder b;
  b.poolString("").poolString("x");
  b.atomType(CoreTypeAtomId::Number);
  const float nan = std::numeric_limits<float>::quiet_NaN();
  b.valueNil().valueVoid().valueUnknown().valueBool(false).valueBool(true);
  b.valueNumber(0.0f).valueNumber(-0.0f).valueNumber(2.0f).valueNumber(nan);
  b.valueString(0).valueString(1).valueEnum(0, 0).valueFunction(0);
  b.number(1.0f).number(0.0f);
  const bool expected[13] = {false, false, false, false, true, false, false,
                             true,  false, false, true,  true, true};
  for (uint32_t k = 0; k < 13; k++) {
    b.beginFunction()
        .instr(Op::PUSH_CONST_VAL, static_cast<int32_t>(k))
        .instr(Op::JMP_IF_FALSE, 3)
        .instr(Op::PUSH_CONST_NUM, 0)
        .instr(Op::RET)
        .instr(Op::PUSH_CONST_NUM, 1)
        .instr(Op::RET);
  }
  std::vector<uint8_t> storage(32 * 1024);
  const ProgramImage image = b.build(storage);

  for (uint32_t k = 0; k < 13; k++) {
    CAPTURE(k);
    Machine machine;
    REQUIRE(startExecution(machine.state, image, k, {}).isOk());
    machine.state.budget = 10;
    const RunResult result = runExecution(machine.state, image);
    REQUIRE(result.status == RunStatus::Done);
    CHECK(result.result.asNumber() == (expected[k] ? 1.0f : 0.0f));
  }
}

namespace {

/** Whether the host object behind every value of the hooked test type still exists. */
bool gHookedObjectExists = true;

/** Field getter shared by the hooked and hookless test types: every field reads 7. */
Value sevenTypeGetter(const wendoo::ExecutionContext&, const Value& /*source*/,
                      uint32_t /*fieldId*/) {
  return Value::number(7.0f);
}

/** Existence hook of the hooked test type: reports {@link gHookedObjectExists}. */
bool hookedTypeExists(const Value& /*source*/) { return gHookedObjectExists; }

/** TypeId the hooked native struct binding is keyed by. */
constexpr uint32_t kHookedTypeId = wendoo::TARGET_TYPE_ATOM_BASE;

/** TypeId the hookless native struct binding is keyed by. */
constexpr uint32_t kHooklessTypeId = wendoo::TARGET_TYPE_ATOM_BASE + 1;

const std::array<wendoo::NativeStructTypeBinding, 2> kExistenceBindings = {
    wendoo::NativeStructTypeBinding{kHookedTypeId, &sevenTypeGetter, nullptr, nullptr,
                                    &hookedTypeExists},
    wendoo::NativeStructTypeBinding{kHooklessTypeId, &sevenTypeGetter, nullptr, nullptr},
};

} // namespace

TEST_CASE("a struct whose type's existence hook reports it gone is falsy, consulted afresh") {
  ProgramBuilder b;
  std::vector<uint8_t> storage(4 * 1024);
  const ProgramImage image = b.build(storage);
  wendoo::TypeRegistry types(image);
  types.setNativeStructBindings({kExistenceBindings.data(), kExistenceBindings.size()});
  const Value hooked = Value::structValue(kHookedTypeId, 0);
  const Value hookless = Value::structValue(kHooklessTypeId, 0);

  gHookedObjectExists = true;
  CHECK(isTruthy(hooked, image, nullptr, &types));
  gHookedObjectExists = false;
  CHECK_FALSE(isTruthy(hooked, image, nullptr, &types));
  // A type with no hook keeps every value truthy, whatever its host object.
  CHECK(isTruthy(hookless, image, nullptr, &types));
  gHookedObjectExists = true;
  CHECK(isTruthy(hooked, image, nullptr, &types));
}

TEST_CASE("JMP_IF_TRUE is the symmetric truthy branch") {
  ProgramBuilder b;
  b.valueBool(true).valueBool(false);
  b.number(1.0f).number(0.0f);
  for (uint32_t k = 0; k < 2; k++) {
    b.beginFunction()
        .instr(Op::PUSH_CONST_VAL, static_cast<int32_t>(k))
        .instr(Op::JMP_IF_TRUE, 3)
        .instr(Op::PUSH_CONST_NUM, 1)
        .instr(Op::RET)
        .instr(Op::PUSH_CONST_NUM, 0)
        .instr(Op::RET);
  }
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  for (uint32_t k = 0; k < 2; k++) {
    CAPTURE(k);
    Machine machine;
    REQUIRE(startExecution(machine.state, image, k, {}).isOk());
    machine.state.budget = 10;
    const RunResult result = runExecution(machine.state, image);
    REQUIRE(result.status == RunStatus::Done);
    // Function 0 pushes true and takes the jump to the marker 1; function 1
    // pushes false and falls through to the marker 0.
    CHECK(result.result.asNumber() == (k == 0 ? 1.0f : 0.0f));
  }
}

TEST_CASE("a heap-built string is truthy unless it is empty") {
  ProgramBuilder b;
  std::vector<uint8_t> storage(4 * 1024);
  const ProgramImage image = b.build(storage);
  std::vector<uint8_t> heapStorage(4 * 1024);
  RegionArena arena(Span<uint8_t>(heapStorage.data(), heapStorage.size()));
  wendoo::ManagedHeap heap(arena, &image);

  Value blank;
  Value empty;
  REQUIRE(heap.newString(" ", 1, nullptr, blank));
  REQUIRE(heap.newString("", 0, nullptr, empty));
  CHECK(isTruthy(blank, image, &heap));
  CHECK_FALSE(isTruthy(empty, image, &heap));
}

TEST_CASE("isTruthy covers the VM-internal value kinds directly") {
  ProgramBuilder b;
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  CHECK(isTruthy(Value::handle(3), image));
  CHECK(!isTruthy(Value::error(ErrorCode::ScriptError), image));
  CHECK(!isTruthy(kNilValue, image));
  CHECK(isTruthy(kTrueValue, image));
  CHECK(!isTruthy(kFalseValue, image));
}

TEST_CASE("WHEN/DO boundaries gate the DO section on the WHEN result") {
  // Mirrors the compiled rule shape: WHEN_START, condition, WHEN_END +4,
  // DO_START, body, RET; the falsy path lands past the DO section.
  ProgramBuilder b;
  b.valueBool(true).valueBool(false).valueNil();
  b.number(42.0f);
  for (uint32_t k = 0; k < 2; k++) {
    b.beginFunction()
        .instr(Op::WHEN_START)
        .instr(Op::PUSH_CONST_VAL, static_cast<int32_t>(k))
        .instr(Op::WHEN_END, 4)
        .instr(Op::DO_START)
        .instr(Op::PUSH_CONST_NUM, 0)
        .instr(Op::RET)
        .instr(Op::PUSH_CONST_VAL, 2)
        .instr(Op::RET);
  }
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  Machine truthy;
  REQUIRE(startExecution(truthy.state, image, 0, {}).isOk());
  truthy.state.budget = 10;
  const RunResult ranDo = runExecution(truthy.state, image);
  REQUIRE(ranDo.status == RunStatus::Done);
  CHECK(ranDo.result.asNumber() == 42.0f);

  Machine falsy;
  REQUIRE(startExecution(falsy.state, image, 1, {}).isOk());
  falsy.state.budget = 10;
  const RunResult skippedDo = runExecution(falsy.state, image);
  REQUIRE(skippedDo.status == RunStatus::Done);
  CHECK(skippedDo.result.tag() == ValueTag::Nil);
}

TEST_CASE("WHEN_END_PRESENT gates the DO section on presence, not truthiness") {
  // Same rule shape as WHEN_END: WHEN_START, value, WHEN_END_PRESENT +4,
  // DO_START, body, RET; the absent (nil) path lands past the DO section. The
  // present-but-falsy value 0 runs DO; nil skips it.
  ProgramBuilder b;
  b.valueNil();    // value pool index 0: nil (absent)
  b.number(0.0f);  // number pool index 0: 0 (present, falsy)
  b.number(42.0f); // number pool index 1: DO sentinel
  // func 0: a present falsy 0 runs DO and returns 42.
  b.beginFunction()
      .instr(Op::WHEN_START)
      .instr(Op::PUSH_CONST_NUM, 0)
      .instr(Op::WHEN_END_PRESENT, 4)
      .instr(Op::DO_START)
      .instr(Op::PUSH_CONST_NUM, 1)
      .instr(Op::RET)
      .instr(Op::PUSH_CONST_VAL, 0)
      .instr(Op::RET);
  // func 1: nil (absent) skips DO and returns nil.
  b.beginFunction()
      .instr(Op::WHEN_START)
      .instr(Op::PUSH_CONST_VAL, 0)
      .instr(Op::WHEN_END_PRESENT, 4)
      .instr(Op::DO_START)
      .instr(Op::PUSH_CONST_NUM, 1)
      .instr(Op::RET)
      .instr(Op::PUSH_CONST_VAL, 0)
      .instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  Machine present;
  REQUIRE(startExecution(present.state, image, 0, {}).isOk());
  present.state.budget = 10;
  const RunResult ranDo = runExecution(present.state, image);
  REQUIRE(ranDo.status == RunStatus::Done);
  CHECK(ranDo.result.asNumber() == 42.0f);

  Machine absent;
  REQUIRE(startExecution(absent.state, image, 1, {}).isOk());
  absent.state.budget = 10;
  const RunResult skippedDo = runExecution(absent.state, image);
  REQUIRE(skippedDo.status == RunStatus::Done);
  CHECK(skippedDo.result.tag() == ValueTag::Nil);
}

TEST_CASE("DO_END is a pure marker") {
  ProgramBuilder b;
  b.number(3.0f);
  b.beginFunction().instr(Op::PUSH_CONST_NUM, 0).instr(Op::DO_END).instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  Machine machine;
  const RunResult result = runProgram(machine, image);
  REQUIRE(result.status == RunStatus::Done);
  CHECK(result.result.asNumber() == 3.0f);
}

TEST_CASE("locals are seeded from args, nil-filled, and frame-indexed") {
  ProgramBuilder b;
  // params 2 + 1 extra local: copy arg 1 into the extra slot and return it.
  b.beginFunction(2, 1)
      .instr(Op::LOAD_LOCAL, 1)
      .instr(Op::STORE_LOCAL, 2)
      .instr(Op::LOAD_LOCAL, 2)
      .instr(Op::RET);
  // The extra local reads nil before any store.
  b.beginFunction(0, 1).instr(Op::LOAD_LOCAL, 0).instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  Machine machine;
  const Value args[3] = {Value::number(10.0f), Value::number(20.0f), Value::number(30.0f)};
  // Excess args beyond numLocals are dropped.
  REQUIRE(startExecution(machine.state, image, 0, Span<const Value>(args, 3)).isOk());
  CHECK(machine.state.localsDepth == 3);
  machine.state.budget = 10;
  const RunResult result = runExecution(machine.state, image);
  REQUIRE(result.status == RunStatus::Done);
  CHECK(result.result.asNumber() == 20.0f);
  CHECK(machine.state.localsDepth == 0);

  Machine nilLocal;
  REQUIRE(startExecution(nilLocal.state, image, 1, {}).isOk());
  nilLocal.state.budget = 10;
  const RunResult nilResult = runExecution(nilLocal.state, image);
  REQUIRE(nilResult.status == RunStatus::Done);
  CHECK(nilResult.result.tag() == ValueTag::Nil);
}

TEST_CASE("LOAD_LOCAL and STORE_LOCAL fault ScriptError out of range") {
  ProgramBuilder b;
  b.number(1.0f);
  b.beginFunction(0, 1).instr(Op::LOAD_LOCAL, 1).instr(Op::RET);
  b.beginFunction(0, 1).instr(Op::PUSH_CONST_NUM, 0).instr(Op::STORE_LOCAL, 1).instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  Machine load;
  REQUIRE(startExecution(load.state, image, 0, {}).isOk());
  load.state.budget = 10;
  const RunResult loadResult = runExecution(load.state, image);
  REQUIRE(loadResult.status == RunStatus::Fault);
  CHECK(loadResult.error == ErrorCode::ScriptError);

  Machine store;
  REQUIRE(startExecution(store.state, image, 1, {}).isOk());
  store.state.budget = 10;
  const RunResult storeResult = runExecution(store.state, image);
  REQUIRE(storeResult.status == RunStatus::Fault);
  CHECK(storeResult.error == ErrorCode::ScriptError);
  CHECK(storeResult.site.pc == 1);
  // The bounds check precedes the pop, so the operand is still on the stack.
  CHECK(store.state.stackDepth == 1);
}

TEST_CASE("RET returns to the caller frame, cleaning stack and locals") {
  ProgramBuilder b;
  b.number(1.0f).number(2.0f).number(3.0f);
  // The "caller" body: a lone RET consuming the callee's pushed result.
  b.beginFunction(0, 1).instr(Op::RET);
  // The "callee" leaks two extra values below its return value.
  b.beginFunction(0, 2)
      .instr(Op::PUSH_CONST_NUM, 0)
      .instr(Op::PUSH_CONST_NUM, 1)
      .instr(Op::PUSH_CONST_NUM, 2)
      .instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  Machine machine;
  REQUIRE(startExecution(machine.state, image, 0, {}).isOk());
  // Seed two caller operands so the callee's base sits above them, then
  // enter the callee as a call in progress (the caller pc already advanced).
  machine.state.stack[0] = Value::number(-1.0f);
  machine.state.stack[1] = Value::number(-2.0f);
  machine.state.stackDepth = 2;
  REQUIRE(startExecution(machine.state, image, 1, {}).isOk());
  CHECK(machine.state.frameDepth == 2);
  CHECK(machine.state.frames[1].base == 2);
  CHECK(machine.state.localsDepth == 3);

  machine.state.budget = 10;
  const RunResult result = runExecution(machine.state, image);
  REQUIRE(result.status == RunStatus::Done);
  CHECK(result.result.asNumber() == 3.0f);
  // The callee's leaked operands were truncated to its base before the
  // return value was pushed, and both frames released their locals.
  CHECK(machine.state.frameDepth == 0);
  CHECK(machine.state.stackDepth == 1);
  CHECK(machine.state.stack[0].asNumber() == 3.0f);
  CHECK(machine.state.localsDepth == 0);
}

TEST_CASE("budget exhaustion suspends at an instruction boundary and resumes") {
  ProgramBuilder b;
  b.number(1.0f).number(2.0f).number(3.0f);
  b.beginFunction()
      .instr(Op::PUSH_CONST_NUM, 0)
      .instr(Op::POP)
      .instr(Op::PUSH_CONST_NUM, 1)
      .instr(Op::POP)
      .instr(Op::PUSH_CONST_NUM, 2)
      .instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  Machine machine;
  REQUIRE(startExecution(machine.state, image, 0, {}).isOk());
  machine.state.budget = 3;
  const RunResult slice = runExecution(machine.state, image);
  REQUIRE(slice.status == RunStatus::Yielded);
  CHECK(machine.state.budget == 0);
  CHECK(machine.state.frames[0].pc == 3);
  REQUIRE(machine.state.stackDepth == 1);
  CHECK(machine.state.stack[0].asNumber() == 2.0f);

  machine.state.budget = 100;
  const RunResult resumed = runExecution(machine.state, image);
  REQUIRE(resumed.status == RunStatus::Done);
  CHECK(resumed.result.asNumber() == 3.0f);
  CHECK(machine.state.budget == 97);
}

TEST_CASE("entering the loop without a positive budget is a host-contract fault") {
  ProgramBuilder b;
  b.number(1.0f);
  b.beginFunction().instr(Op::PUSH_CONST_NUM, 0).instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  Machine machine;
  REQUIRE(startExecution(machine.state, image, 0, {}).isOk());
  machine.state.budget = 0;
  const RunResult guarded = runExecution(machine.state, image);
  REQUIRE(guarded.status == RunStatus::Fault);
  CHECK(guarded.error == ErrorCode::HostError);
  CHECK(guarded.site.funcId == kNoFuncId);
  // The state is untouched and still runnable.
  CHECK(machine.state.frames[0].pc == 0);
  CHECK(machine.state.stackDepth == 0);
  machine.state.budget = 10;
  const RunResult result = runExecution(machine.state, image);
  REQUIRE(result.status == RunStatus::Done);
  CHECK(result.result.asNumber() == 1.0f);
}

TEST_CASE("popping opcodes fault StackUnderflow on an empty stack") {
  const Op poppers[8] = {Op::POP,          Op::DUP,         Op::SWAP,     Op::STACK_SET_REL,
                         Op::JMP_IF_FALSE, Op::JMP_IF_TRUE, Op::WHEN_END, Op::WHEN_END_PRESENT};
  for (const Op op : poppers) {
    CAPTURE(static_cast<int>(op));
    ProgramBuilder b;
    b.beginFunction().instr(op, 1).instr(Op::RET);
    std::vector<uint8_t> storage(16 * 1024);
    const ProgramImage image = b.build(storage);

    Machine machine;
    const RunResult result = runProgram(machine, image);
    REQUIRE(result.status == RunStatus::Fault);
    CHECK(result.error == ErrorCode::StackUnderflow);
    CHECK(result.site.funcId == 0);
    CHECK(result.site.pc == 0);
  }
}

TEST_CASE("RET on an empty stack faults StackUnderflow") {
  ProgramBuilder b;
  b.beginFunction().instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  Machine machine;
  const RunResult result = runProgram(machine, image);
  REQUIRE(result.status == RunStatus::Fault);
  CHECK(result.error == ErrorCode::StackUnderflow);
}

TEST_CASE("SWAP with one value faults StackUnderflow") {
  ProgramBuilder b;
  b.number(1.0f);
  b.beginFunction().instr(Op::PUSH_CONST_NUM, 0).instr(Op::SWAP).instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  Machine machine;
  const RunResult result = runProgram(machine, image);
  REQUIRE(result.status == RunStatus::Fault);
  CHECK(result.error == ErrorCode::StackUnderflow);
  CHECK(result.site.pc == 1);
}

TEST_CASE("pushing past the operand-stack limit faults StackOverflow") {
  ProgramBuilder b;
  b.number(1.0f);
  b.beginFunction()
      .instr(Op::PUSH_CONST_NUM, 0)
      .instr(Op::PUSH_CONST_NUM, 0)
      .instr(Op::PUSH_CONST_NUM, 0)
      .instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  Machine machine(2);
  const RunResult result = runProgram(machine, image);
  REQUIRE(result.status == RunStatus::Fault);
  CHECK(result.error == ErrorCode::StackOverflow);
  CHECK(result.site.pc == 2);
  CHECK(machine.state.stackDepth == 2);
}

TEST_CASE("startExecution rejects bad funcIds and exhausted regions") {
  ProgramBuilder b;
  b.beginFunction(0, 4).instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  Machine machine;
  const Status badFunc = startExecution(machine.state, image, 9, {});
  REQUIRE(!badFunc.isOk());
  CHECK(badFunc.error() == ErrorCode::HostError);

  Machine noLocals(kDeviceProfileCaps.maxStackSize, 2);
  const Status localsFull = startExecution(noLocals.state, image, 0, {});
  REQUIRE(!localsFull.isOk());
  CHECK(localsFull.error() == ErrorCode::StackOverflow);

  Machine noFrames(kDeviceProfileCaps.maxStackSize, kDeviceProfileCaps.maxLocalsSize, 1);
  REQUIRE(startExecution(noFrames.state, image, 0, {}).isOk());
  const Status framesFull = startExecution(noFrames.state, image, 0, {});
  REQUIRE(!framesFull.isOk());
  CHECK(framesFull.error() == ErrorCode::StackOverflow);
}

TEST_CASE("a jump landing outside the function faults ScriptError at the bad pc") {
  ProgramBuilder b;
  b.beginFunction().instr(Op::JMP, 5).instr(Op::RET);
  b.beginFunction().instr(Op::JMP, -1).instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  Machine forward;
  REQUIRE(startExecution(forward.state, image, 0, {}).isOk());
  forward.state.budget = 10;
  const RunResult pastEnd = runExecution(forward.state, image);
  REQUIRE(pastEnd.status == RunStatus::Fault);
  CHECK(pastEnd.error == ErrorCode::ScriptError);
  CHECK(pastEnd.site.funcId == 0);
  CHECK(pastEnd.site.pc == 5);

  // A negative pc wraps the unsigned counter and lands out of bounds.
  Machine backward;
  REQUIRE(startExecution(backward.state, image, 1, {}).isOk());
  backward.state.budget = 10;
  const RunResult beforeStart = runExecution(backward.state, image);
  REQUIRE(beforeStart.status == RunStatus::Fault);
  CHECK(beforeStart.error == ErrorCode::ScriptError);
}

TEST_CASE("running with no live frame faults ScriptError") {
  ProgramBuilder b;
  b.valueNil();
  b.beginFunction().instr(Op::PUSH_CONST_VAL, 0).instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  Machine never;
  never.state.budget = 10;
  const RunResult unstarted = runExecution(never.state, image);
  REQUIRE(unstarted.status == RunStatus::Fault);
  CHECK(unstarted.error == ErrorCode::ScriptError);
  CHECK(unstarted.site.funcId == kNoFuncId);

  Machine machine;
  const RunResult completed = runProgram(machine, image);
  REQUIRE(completed.status == RunStatus::Done);
  machine.state.budget = 10;
  const RunResult reentered = runExecution(machine.state, image);
  REQUIRE(reentered.status == RunStatus::Fault);
  CHECK(reentered.error == ErrorCode::ScriptError);
}

// The reserved opcode numbers carry no VM handler; every other declared
// opcode is a contract opcode the dispatch loop must implement.
bool isReservedOp(Op op) {
  return op == Op::RESERVED_111 || op == Op::RESERVED_112 || op == Op::RESERVED_114;
}

TEST_CASE("every contract opcode has an implemented dispatch arm") {
  // Every opcode of the operand schema has a dispatch arm, except the reserved
  // numbers, which have none.
  for (const OpOperandSchema& row : kOperandSchema) {
    CAPTURE(static_cast<int>(row.op));
    if (isReservedOp(row.op)) {
      CHECK_FALSE(isImplementedOp(row.op));
    } else {
      CHECK(isImplementedOp(row.op));
    }
  }
}

TEST_CASE("the reserved opcodes fault ScriptError deterministically") {
  for (const OpOperandSchema& row : kOperandSchema) {
    if (!isReservedOp(row.op)) {
      continue;
    }
    CAPTURE(static_cast<int>(row.op));
    ProgramBuilder b;
    b.beginFunction().instr(row.op).instr(Op::RET);
    std::vector<uint8_t> storage(16 * 1024);
    const ProgramImage image = b.build(storage);

    Machine machine;
    const RunResult result = runProgram(machine, image);
    REQUIRE(result.status == RunStatus::Fault);
    CHECK(result.error == ErrorCode::ScriptError);
    CHECK(result.site.funcId == 0);
    CHECK(result.site.pc == 0);
  }
}

TEST_CASE("opcode 114 over a struct value faults ScriptError and pops nothing") {
  ProgramBuilder b;
  b.poolString("Pair");
  b.structType(0, 1);
  b.beginFunction().instr(Op::STRUCT_NEW, 0, 0).instr(Op::RESERVED_114).instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  std::vector<uint8_t> heapStorage(16 * 1024);
  RegionArena arena(Span<uint8_t>(heapStorage.data(), heapStorage.size()));
  wendoo::ManagedHeap heap(arena);
  const wendoo::RuntimeSurface surface{nullptr, {}, nullptr, &heap};
  Machine machine;
  const RunResult result = runProgram(machine, image, {}, 1000, surface);
  REQUIRE(result.status == RunStatus::Fault);
  CHECK(result.error == ErrorCode::ScriptError);
  CHECK(result.site.pc == 1);
  CHECK(machine.state.stackDepth == 1);
}

TEST_CASE("HOST_ACTION_CALL of an unregistered action id faults ScriptError") {
  // The committed device fixture's call shape: two nil args, then
  // HOST_ACTION_CALL with the stable action id, argc, and callSiteId. No
  // binding table is supplied, so the existence check fails.
  ProgramBuilder b;
  b.valueNil();
  b.beginFunction()
      .instr(Op::WHEN_START)
      .instr(Op::PUSH_CONST_VAL, 0)
      .instr(Op::PUSH_CONST_VAL, 0)
      .instr(Op::HOST_ACTION_CALL, 0x400, 2, 0)
      .instr(Op::WHEN_END, 2)
      .instr(Op::PUSH_CONST_VAL, 0)
      .instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  Machine machine;
  const RunResult result = runProgram(machine, image);
  REQUIRE(result.status == RunStatus::Fault);
  CHECK(result.error == ErrorCode::ScriptError);
  CHECK(result.site.pc == 3);
  // The args stay where the fault left them; nothing was popped.
  CHECK(machine.state.stackDepth == 2);
}

TEST_CASE("an opcode value outside the declared set faults, never UB") {
  const Instr code[2] = {{static_cast<Op>(200), 0, 0, 0}, {Op::RET, 0, 0, 0}};
  const FunctionBytecode fn{0, 2, 0, 0, 0, kNoTypeIdx};
  ProgramImage image{};
  image.functions = Span<const FunctionBytecode>(&fn, 1);
  image.instructions = Span<const Instr>(code, 2);

  Machine machine;
  REQUIRE(startExecution(machine.state, image, 0, {}).isOk());
  machine.state.budget = 10;
  const RunResult result = runExecution(machine.state, image);
  REQUIRE(result.status == RunStatus::Fault);
  CHECK(result.error == ErrorCode::ScriptError);
  CHECK(result.site.pc == 0);
}

TEST_CASE("a suspended state survives while an independent state runs to completion") {
  ProgramBuilder b;
  b.number(1.0f).number(2.0f).number(3.0f);
  b.beginFunction()
      .instr(Op::PUSH_CONST_NUM, 0)
      .instr(Op::PUSH_CONST_NUM, 1)
      .instr(Op::PUSH_CONST_NUM, 2)
      .instr(Op::SWAP)
      .instr(Op::POP)
      .instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  std::array<uint8_t, 32 * sizeof(Value) + 8 * sizeof(Frame)> arenaBytes;
  RegionArena arena(Span<uint8_t>(arenaBytes.data(), arenaBytes.size()));

  // Each state's regions come from independent arena allocations, mirroring the
  // per-fiber regions the scheduler draws on. They are pre-allocated to their
  // full capacity with no grow allocator, so the caps double as fixed sizes.
  const auto bindState = [&](uint32_t stackSlots, uint32_t localSlots, uint32_t frameSlots) {
    ExecutionState state{};
    state.stack =
        static_cast<Value*>(arena.allocateBytes(stackSlots * sizeof(Value), alignof(Value)));
    state.stackLimit = stackSlots;
    state.stackCapacity = stackSlots;
    state.locals =
        static_cast<Value*>(arena.allocateBytes(localSlots * sizeof(Value), alignof(Value)));
    state.localsLimit = localSlots;
    state.localsCapacity = localSlots;
    state.frames =
        static_cast<Frame*>(arena.allocateBytes(frameSlots * sizeof(Frame), alignof(Frame)));
    state.frameLimit = frameSlots;
    state.frameCapacity = frameSlots;
    REQUIRE(state.stack != nullptr);
    REQUIRE(state.locals != nullptr);
    REQUIRE(state.frames != nullptr);
    return state;
  };

  // Suspend the first state two instructions in.
  ExecutionState suspended = bindState(8, 4, 2);
  REQUIRE(startExecution(suspended, image, 0, {}).isOk());
  suspended.budget = 2;
  REQUIRE(runExecution(suspended, image).status == RunStatus::Yielded);

  // A second, independent state runs to completion.
  ExecutionState transient = bindState(8, 4, 2);
  REQUIRE(startExecution(transient, image, 0, {}).isOk());
  transient.budget = 100;
  const RunResult transientResult = runExecution(transient, image);
  REQUIRE(transientResult.status == RunStatus::Done);
  CHECK(transientResult.result.asNumber() == 3.0f);

  // The suspended state's live range was untouched; it resumes and finishes.
  CHECK(suspended.stack[0].asNumber() == 1.0f);
  CHECK(suspended.stack[1].asNumber() == 2.0f);
  suspended.budget = 100;
  const RunResult resumed = runExecution(suspended, image);
  REQUIRE(resumed.status == RunStatus::Done);
  CHECK(resumed.result.asNumber() == 3.0f);
}

namespace {

/** Observer recording host-action dispatches and faults for assertions. */
struct RecordingObserver : wendoo::VmObserver {
  struct ActionCall {
    uint32_t actionId;
    uint32_t callSiteId;
    std::vector<Value> args;
    Value result;
  };
  struct Fault {
    uint32_t fiberId;
    ErrorCode code;
  };
  std::vector<ActionCall> actionCalls;
  std::vector<Fault> faults;

  void onHostActionCall(uint32_t actionId, uint32_t callSiteId, Span<const Value> args,
                        const Value& result) override {
    ActionCall call{actionId, callSiteId, {}, result};
    for (size_t i = 0; i < args.size(); i++) {
      call.args.push_back(args[i]);
    }
    actionCalls.push_back(call);
  }

  void onFiberFault(uint32_t fiberId, ErrorCode code) override {
    faults.push_back(Fault{fiberId, code});
  }
};

/** Body summing its numeric args and stashing the call's arg count in callsite state. */
Value execSumAction(void* hostData, wendoo::ExecutionContext& ctx, Span<const Value> args) {
  static_cast<void>(hostData);
  float sum = 0.0f;
  for (size_t i = 0; i < args.size(); i++) {
    if (args[i].isNumber()) {
      sum += args[i].asNumber();
    }
  }
  ctx.setCallSiteState(Value::number(static_cast<float>(args.size())));
  return Value::number(sum);
}

} // namespace

TEST_CASE("bindSlots seeds a variable slot from the program's starting value") {
  ProgramBuilder b;
  b.poolString("count");
  b.poolString("label");
  b.valueNumber(0.0f); // value slot 0
  b.valueString(1);    // value slot 1
  b.valueBool(false);  // value slot 2
  b.brainVariable(0, 0);
  b.brainVariable(1, 1);
  b.brainVariable(0, 2);
  // A fourth slot declares no starting value.
  b.brainVariable(1);
  b.beginFunction().instr(Op::LOAD_VAR_SLOT, 0).instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  REQUIRE(image.variableInitValues.size() == 4);
  CHECK(image.variableInitValues[0] == 0);
  CHECK(image.variableInitValues[3] == wendoo::kNoVariableInit);

  std::array<uint8_t, 512> ctxStorage;
  wendoo::RegionArena ctxArena(Span<uint8_t>(ctxStorage.data(), ctxStorage.size()));
  wendoo::ExecutionContext ctx;
  REQUIRE(ctx.bindSlots(ctxArena, 4, 0, 0, 0, 0, image.variableInitValues, image.constValues));

  CHECK(ctx.variables[0].tag() == ValueTag::Number);
  CHECK(ctx.variables[0].asNumber() == 0.0f);
  CHECK(ctx.variables[1].tag() == ValueTag::String);
  CHECK(ctx.variables[2].tag() == ValueTag::Boolean);
  CHECK(ctx.variables[2].asBoolean() == false);
  CHECK(ctx.variables[3].tag() == ValueTag::Nil);

  // The seeded value is what LOAD_VAR_SLOT observes before any store.
  wendoo::RuntimeSurface surface;
  surface.context = &ctx;
  Machine machine;
  const RunResult loaded = runProgram(machine, image, {}, 1000, surface);
  REQUIRE(loaded.status == RunStatus::Done);
  CHECK(loaded.result.tag() == ValueTag::Number);
  CHECK(loaded.result.asNumber() == 0.0f);
}

TEST_CASE("LOAD_VAR_SLOT and STORE_VAR_SLOT round-trip brain variables") {
  ProgramBuilder b;
  b.poolString("counter");
  b.number(9.0f);
  b.brainVariable(0);
  b.beginFunction()
      .instr(Op::PUSH_CONST_NUM, 0)
      .instr(Op::STORE_VAR_SLOT, 0)
      .instr(Op::LOAD_VAR_SLOT, 0)
      .instr(Op::RET);
  // An unstored slot loads nil.
  b.beginFunction().instr(Op::LOAD_VAR_SLOT, 0).instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  std::array<uint8_t, 256> ctxStorage;
  wendoo::RegionArena ctxArena(Span<uint8_t>(ctxStorage.data(), ctxStorage.size()));
  wendoo::ExecutionContext ctx;
  REQUIRE(ctx.bindSlots(ctxArena, 1, 0));
  wendoo::RuntimeSurface surface;
  surface.context = &ctx;

  Machine machine;
  const RunResult stored = runProgram(machine, image, {}, 1000, surface);
  REQUIRE(stored.status == RunStatus::Done);
  CHECK(stored.result.asNumber() == 9.0f);
  CHECK(ctx.variables[0].asNumber() == 9.0f);

  std::array<uint8_t, 256> freshStorage;
  wendoo::RegionArena freshArena(Span<uint8_t>(freshStorage.data(), freshStorage.size()));
  wendoo::ExecutionContext fresh;
  REQUIRE(fresh.bindSlots(freshArena, 1, 0));
  surface.context = &fresh;
  Machine unstored;
  REQUIRE(startExecution(unstored.state, image, 1, {}).isOk());
  unstored.state.budget = 10;
  const RunResult nilLoad = runExecution(unstored.state, image, surface);
  REQUIRE(nilLoad.status == RunStatus::Done);
  CHECK(nilLoad.result.tag() == ValueTag::Nil);
}

TEST_CASE("LOAD_SYSTEM_VAR and STORE_SYSTEM_VAR round-trip the System store") {
  ProgramBuilder b;
  b.number(9.0f);
  b.beginFunction()
      .instr(Op::PUSH_CONST_NUM, 0)
      .instr(Op::STORE_SYSTEM_VAR, 0)
      .instr(Op::LOAD_SYSTEM_VAR, 0)
      .instr(Op::RET);
  // An unwritten / out-of-range System slot loads nil.
  b.beginFunction().instr(Op::LOAD_SYSTEM_VAR, 0).instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  std::array<uint8_t, 256> ctxStorage;
  wendoo::RegionArena ctxArena(Span<uint8_t>(ctxStorage.data(), ctxStorage.size()));
  wendoo::ExecutionContext ctx;
  REQUIRE(ctx.bindSlots(ctxArena, 0, 0, 0, 1));
  wendoo::RuntimeSurface surface;
  surface.context = &ctx;

  Machine machine;
  const RunResult stored = runProgram(machine, image, {}, 1000, surface);
  REQUIRE(stored.status == RunStatus::Done);
  CHECK(stored.result.asNumber() == 9.0f);
  CHECK(ctx.systemStore[0].asNumber() == 9.0f);

  // A context with no System slots reads nil for any slot (out of range).
  std::array<uint8_t, 256> freshStorage;
  wendoo::RegionArena freshArena(Span<uint8_t>(freshStorage.data(), freshStorage.size()));
  wendoo::ExecutionContext fresh;
  REQUIRE(fresh.bindSlots(freshArena, 0, 0, 0, 0));
  surface.context = &fresh;
  Machine unstored;
  REQUIRE(startExecution(unstored.state, image, 1, {}).isOk());
  unstored.state.budget = 10;
  const RunResult nilLoad = runExecution(unstored.state, image, surface);
  REQUIRE(nilLoad.status == RunStatus::Done);
  CHECK(nilLoad.result.tag() == ValueTag::Nil);
}

TEST_CASE("var-slot opcodes fault ScriptError past the variable table") {
  ProgramBuilder b;
  b.poolString("v");
  b.number(1.0f);
  b.brainVariable(0);
  b.beginFunction().instr(Op::LOAD_VAR_SLOT, 1).instr(Op::RET);
  b.beginFunction().instr(Op::PUSH_CONST_NUM, 0).instr(Op::STORE_VAR_SLOT, 1).instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  wendoo::ExecutionContext ctx;
  wendoo::RuntimeSurface surface;
  surface.context = &ctx;

  for (uint32_t funcId = 0; funcId < 2; funcId++) {
    CAPTURE(funcId);
    Machine machine;
    REQUIRE(startExecution(machine.state, image, funcId, {}).isOk());
    machine.state.budget = 10;
    const RunResult result = runExecution(machine.state, image, surface);
    REQUIRE(result.status == RunStatus::Fault);
    CHECK(result.error == ErrorCode::ScriptError);
  }
}

TEST_CASE("var-slot opcodes without a bound context fault HostError") {
  ProgramBuilder b;
  b.poolString("v");
  b.brainVariable(0);
  b.beginFunction().instr(Op::LOAD_VAR_SLOT, 0).instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  Machine machine;
  const RunResult result = runProgram(machine, image);
  REQUIRE(result.status == RunStatus::Fault);
  CHECK(result.error == ErrorCode::HostError);
}

TEST_CASE("HOST_ACTION_CALL dispatches the registered body per the calling convention") {
  ProgramBuilder b;
  b.number(2.5f).number(4.0f);
  b.valueNil();
  b.beginFunction()
      .instr(Op::PUSH_CONST_NUM, 0)
      .instr(Op::PUSH_CONST_VAL, 0)
      .instr(Op::PUSH_CONST_NUM, 1)
      .instr(Op::HOST_ACTION_CALL, 7, 3, 5)
      .instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  const wendoo::HostActionBinding bindings[1] = {{7, &execSumAction, nullptr, nullptr}};
  std::array<uint8_t, 256> ctxStorage;
  wendoo::RegionArena ctxArena(Span<uint8_t>(ctxStorage.data(), ctxStorage.size()));
  wendoo::ExecutionContext ctx;
  REQUIRE(ctx.bindSlots(ctxArena, 0, 6));
  RecordingObserver observer;
  wendoo::RuntimeSurface surface;
  surface.context = &ctx;
  surface.actions = Span<const wendoo::HostActionBinding>(bindings, 1);
  surface.observer = &observer;

  Machine machine;
  const RunResult result = runProgram(machine, image, {}, 1000, surface);
  REQUIRE(result.status == RunStatus::Done);
  // The body summed the numeric args; the nil slot contributed nothing.
  CHECK(result.result.asNumber() == 6.5f);
  // The args were popped and the result pushed in their place.
  CHECK(machine.state.stackDepth == 1);

  // The binding observed the positional buffer and the bound call site.
  REQUIRE(observer.actionCalls.size() == 1);
  CHECK(observer.actionCalls[0].actionId == 7);
  CHECK(observer.actionCalls[0].callSiteId == 5);
  REQUIRE(observer.actionCalls[0].args.size() == 3);
  CHECK(observer.actionCalls[0].args[0].asNumber() == 2.5f);
  CHECK(observer.actionCalls[0].args[1].tag() == ValueTag::Nil);
  CHECK(observer.actionCalls[0].args[2].asNumber() == 4.0f);
  CHECK(observer.actionCalls[0].result.asNumber() == 6.5f);

  // The callsite binding was keyed by the instruction's callSiteId and reset
  // after the dispatch returned.
  CHECK(ctx.callSiteStatePresent[5]);
  CHECK(ctx.callSiteStates[5].asNumber() == 3.0f);
  CHECK(ctx.currentCallSiteId == wendoo::kNoCallSiteId);
}

TEST_CASE("HOST_ACTION_CALL faults StackUnderflow when argc exceeds the stack") {
  ProgramBuilder b;
  b.valueNil();
  b.beginFunction()
      .instr(Op::PUSH_CONST_VAL, 0)
      .instr(Op::HOST_ACTION_CALL, 7, 2, 0)
      .instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  const wendoo::HostActionBinding bindings[1] = {{7, &execSumAction, nullptr, nullptr}};
  wendoo::ExecutionContext ctx;
  wendoo::RuntimeSurface surface;
  surface.context = &ctx;
  surface.actions = Span<const wendoo::HostActionBinding>(bindings, 1);

  Machine machine;
  const RunResult result = runProgram(machine, image, {}, 1000, surface);
  REQUIRE(result.status == RunStatus::Fault);
  CHECK(result.error == ErrorCode::StackUnderflow);
  CHECK(result.site.pc == 1);
}

namespace {

// A sync host action whose body faults through its err return.
Value execErrAction(void*, wendoo::ExecutionContext&, Span<const Value>) {
  return Value::error(ErrorCode::HostError);
}

} // namespace

TEST_CASE(
    "HOST_ACTION_CALL rebinds the running fiber's call site and rule when its body returns err") {
  ProgramBuilder b;
  b.beginFunction().instr(Op::HOST_ACTION_CALL, 7, 0, 5).instr(Op::RET);
  b.ruleFunc(0);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  const wendoo::HostActionBinding bindings[1] = {{7, &execErrAction, nullptr, nullptr}};
  std::array<uint8_t, 256> ctxStorage;
  wendoo::RegionArena ctxArena(Span<uint8_t>(ctxStorage.data(), ctxStorage.size()));
  wendoo::ExecutionContext ctx;
  REQUIRE(ctx.bindSlots(ctxArena, 0, 6));
  // Seeded off the fiber's own bindings so the rebind is observable.
  ctx.currentCallSiteId = 99;
  ctx.currentRuleFuncId = 99;
  wendoo::RuntimeSurface surface;
  surface.context = &ctx;
  surface.actions = Span<const wendoo::HostActionBinding>(bindings, 1);

  Machine machine;
  const RunResult result = runProgram(machine, image, {}, 1000, surface);
  REQUIRE(result.status == RunStatus::Fault);
  CHECK(result.error == ErrorCode::HostError);
  CHECK(ctx.currentCallSiteId == wendoo::kNoCallSiteId);
  CHECK(ctx.currentRuleFuncId == 0);
}

TEST_CASE("HOST_ACTION_CALL with a registered action but no context faults HostError") {
  ProgramBuilder b;
  b.beginFunction().instr(Op::HOST_ACTION_CALL, 7, 0, 0).instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  const wendoo::HostActionBinding bindings[1] = {{7, &execSumAction, nullptr, nullptr}};
  wendoo::RuntimeSurface surface;
  surface.actions = Span<const wendoo::HostActionBinding>(bindings, 1);

  Machine machine;
  const RunResult result = runProgram(machine, image, {}, 1000, surface);
  REQUIRE(result.status == RunStatus::Fault);
  CHECK(result.error == ErrorCode::HostError);
}

TEST_CASE("resetCallSite drops one call site's record and re-arms its initializer gate") {
  std::array<uint8_t, 512> ctxStorage;
  wendoo::RegionArena ctxArena(Span<uint8_t>(ctxStorage.data(), ctxStorage.size()));
  wendoo::ExecutionContext ctx;
  // Two call sites, each with a two-wide bytecode callsite-var row.
  REQUIRE(ctx.bindSlots(ctxArena, 0, 2, 2));

  REQUIRE(ctx.ensureCallSite(0));
  REQUIRE(ctx.ensureCallSite(1));
  ctx.currentCallSiteId = 0;
  ctx.setCallSiteState(Value::number(1.0f));
  ctx.setCallSiteSlot(0, 0, Value::number(2.0f));
  ctx.setCallSiteSlot(0, 1, Value::number(3.0f));
  ctx.currentCallSiteId = 1;
  ctx.setCallSiteState(Value::number(4.0f));
  ctx.setCallSiteSlot(1, 0, Value::number(5.0f));

  ctx.resetCallSite(0);

  // The reset call site reads as an untouched one: no host state, a nil slot
  // row, and a gate that fires again.
  ctx.currentCallSiteId = 0;
  CHECK(ctx.hasCallSiteState() == false);
  CHECK(ctx.callSiteStates[0].tag() == ValueTag::Nil);
  CHECK(ctx.callSiteSlot(0, 0).tag() == ValueTag::Nil);
  CHECK(ctx.callSiteSlot(0, 1).tag() == ValueTag::Nil);

  // The un-reset call site keeps its host state, its slots, and its spent gate.
  ctx.currentCallSiteId = 1;
  CHECK(ctx.hasCallSiteState());
  CHECK(ctx.callSiteState().asNumber() == 4.0f);
  CHECK(ctx.callSiteSlot(1, 0).asNumber() == 5.0f);
  CHECK(ctx.ensureCallSite(1) == false);

  CHECK(ctx.ensureCallSite(0));
}

// ---- Structs, closures, and function calls ----

namespace {

/** A heap-backed surface for the struct/closure opcodes; no collection fires at
 * these test sizes, so the heap needs no root source. */
struct HeapHarness {
  std::vector<uint8_t> storage = std::vector<uint8_t>(16 * 1024);
  RegionArena arena{Span<uint8_t>(storage.data(), storage.size())};
  wendoo::ManagedHeap heap{arena};
  wendoo::RuntimeSurface surface{nullptr, {}, nullptr, &heap};
};

/** Field getter of the rejecting native struct type: every field reads nil. */
Value rejectingTypeGetter(const wendoo::ExecutionContext&, const Value& /*source*/,
                          uint32_t /*fieldId*/) {
  return kNilValue;
}

/** Field setter of the rejecting native struct type: every write is refused. */
bool rejectingTypeSetter(const Value& /*source*/, uint32_t /*fieldId*/, const Value& /*value*/) {
  return false;
}

/**
 * TypeId the rejecting native struct binding is keyed by: the type-table index
 * of the struct type the tests below build their values from.
 */
constexpr uint32_t kRejectingTypeId = 0;

const std::array<wendoo::NativeStructTypeBinding, 1> kRejectingStructBindings = {
    wendoo::NativeStructTypeBinding{kRejectingTypeId, &rejectingTypeGetter, &rejectingTypeSetter,
                                    nullptr}};

/** A heap-backed surface whose type registry resolves the rejecting native struct type. */
struct RejectingTypeHarness {
  explicit RejectingTypeHarness(const ProgramImage& image) : types(image) {
    types.setNativeStructBindings(
        {kRejectingStructBindings.data(), kRejectingStructBindings.size()});
    surface.types = &types;
  }

  std::vector<uint8_t> storage = std::vector<uint8_t>(16 * 1024);
  RegionArena arena{Span<uint8_t>(storage.data(), storage.size())};
  wendoo::ManagedHeap heap{arena};
  wendoo::TypeRegistry types;
  wendoo::RuntimeSurface surface{nullptr, {}, nullptr, &heap};
};

} // namespace

TEST_CASE("STRUCT_SET_FIELD faults ScriptError when the registered field setter rejects") {
  ProgramBuilder b;
  b.poolString("Pair");
  b.structType(0, 1);
  b.number(7.0f);
  // s.0 = 7 dispatches the type's setter, which refuses the write.
  b.beginFunction()
      .instr(Op::STRUCT_NEW, 0, 0)
      .instr(Op::PUSH_CONST_NUM, 0)
      .instr(Op::STRUCT_SET_FIELD, 0)
      .instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  RejectingTypeHarness h(image);
  Machine machine;
  const RunResult result = runProgram(machine, image, {}, 1000, h.surface);
  REQUIRE(result.status == RunStatus::Fault);
  CHECK(result.error == ErrorCode::ScriptError);
  // pc 2 is the STRUCT_SET_FIELD instruction.
  CHECK(result.site.pc == 2);
}

TEST_CASE("SET_FIELD faults ScriptError when the registered field setter rejects") {
  ProgramBuilder b;
  b.poolString("Pair");
  b.poolString("x");
  b.structType(0, 1, {{1, 0}});
  b.number(7.0f);
  // The name resolves to field 0, so the write reaches the type's setter,
  // which refuses it.
  b.beginFunction()
      .instr(Op::STRUCT_NEW, 0, 0)
      .instr(Op::PUSH_CONST_STR, 1)
      .instr(Op::PUSH_CONST_NUM, 0)
      .instr(Op::SET_FIELD)
      .instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  RejectingTypeHarness h(image);
  Machine machine;
  const RunResult result = runProgram(machine, image, {}, 1000, h.surface);
  REQUIRE(result.status == RunStatus::Fault);
  CHECK(result.error == ErrorCode::ScriptError);
  // pc 3 is the SET_FIELD instruction.
  CHECK(result.site.pc == 3);
}

TEST_CASE("STRUCT_SET_FIELD is a pure store visible through every struct reference") {
  ProgramBuilder b;
  b.poolString("Pair");
  b.poolString("x");
  b.structType(0, 2, {{1, 0}});
  b.number(7.0f);
  // local0 = new Pair; local1 = the same handle (an alias); write field 0 of one
  // and read it back through the other.
  b.beginFunction(0, 2)
      .instr(Op::STRUCT_NEW, 0, 0)
      .instr(Op::STORE_LOCAL, 0)
      .instr(Op::LOAD_LOCAL, 0)
      .instr(Op::STORE_LOCAL, 1)
      .instr(Op::LOAD_LOCAL, 0)
      .instr(Op::PUSH_CONST_NUM, 0)
      .instr(Op::STRUCT_SET_FIELD, 0)
      .instr(Op::POP)
      .instr(Op::LOAD_LOCAL, 1)
      .instr(Op::PUSH_CONST_STR, 1)
      .instr(Op::GET_FIELD)
      .instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  wendoo::TypeRegistry types(image);
  HeapHarness h;
  h.surface.types = &types;
  Machine machine;
  const RunResult result = runProgram(machine, image, {}, 1000, h.surface);
  REQUIRE(result.status == RunStatus::Done);
  CHECK(result.result.asNumber() == 7.0f);
}

TEST_CASE("STRUCT_DEEP_COPY breaks aliasing so the original mutation is invisible") {
  ProgramBuilder b;
  b.poolString("Pair");
  b.poolString("x");
  b.structType(0, 2, {{1, 0}});
  b.number(7.0f).number(9.0f);
  // local0 = new Pair{0: 7}; local1 = deep copy; mutate the original's field 0
  // to 9; the copy still reads 7.
  b.beginFunction(0, 2)
      .instr(Op::STRUCT_NEW, 0, 0)
      .instr(Op::STORE_LOCAL, 0)
      .instr(Op::LOAD_LOCAL, 0)
      .instr(Op::PUSH_CONST_NUM, 0)
      .instr(Op::STRUCT_SET_FIELD, 0)
      .instr(Op::POP)
      .instr(Op::LOAD_LOCAL, 0)
      .instr(Op::STRUCT_DEEP_COPY)
      .instr(Op::STORE_LOCAL, 1)
      .instr(Op::LOAD_LOCAL, 0)
      .instr(Op::PUSH_CONST_NUM, 1)
      .instr(Op::STRUCT_SET_FIELD, 0)
      .instr(Op::POP)
      .instr(Op::LOAD_LOCAL, 1)
      .instr(Op::PUSH_CONST_STR, 1)
      .instr(Op::GET_FIELD)
      .instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  wendoo::TypeRegistry types(image);
  HeapHarness h;
  h.surface.types = &types;
  Machine machine;
  const RunResult result = runProgram(machine, image, {}, 1000, h.surface);
  REQUIRE(result.status == RunStatus::Done);
  CHECK(result.result.asNumber() == 7.0f);
}

TEST_CASE("STRUCT_NEW with a non-zero reserved operand faults ScriptError") {
  ProgramBuilder b;
  b.poolString("Pair");
  b.structType(0, 2);
  b.beginFunction().instr(Op::STRUCT_NEW, 1, 0).instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  HeapHarness h;
  Machine machine;
  const RunResult result = runProgram(machine, image, {}, 1000, h.surface);
  REQUIRE(result.status == RunStatus::Fault);
  CHECK(result.error == ErrorCode::ScriptError);
  CHECK(result.site.pc == 0);
}

TEST_CASE("SET_FIELD of a name the type lacks leaves its declared fields as they are") {
  ProgramBuilder b;
  b.poolString("Pair");
  b.poolString("x");
  b.poolString("y");
  b.structType(0, 1, {{2, 0}});
  b.number(5.0f).number(8.0f);
  // The type declares "y" as field 0 and no "x": s.0 = 5; SET_FIELD "x" = 8
  // adds a field; GET_FIELD "y" still reads 5.
  b.beginFunction(0, 1)
      .instr(Op::STRUCT_NEW, 0, 0)
      .instr(Op::STORE_LOCAL, 0)
      .instr(Op::LOAD_LOCAL, 0)
      .instr(Op::PUSH_CONST_NUM, 0)
      .instr(Op::STRUCT_SET_FIELD, 0)
      .instr(Op::POP)
      .instr(Op::LOAD_LOCAL, 0)
      .instr(Op::PUSH_CONST_STR, 1)
      .instr(Op::PUSH_CONST_NUM, 1)
      .instr(Op::SET_FIELD)
      .instr(Op::POP)
      .instr(Op::LOAD_LOCAL, 0)
      .instr(Op::PUSH_CONST_STR, 2)
      .instr(Op::GET_FIELD)
      .instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  wendoo::TypeRegistry types(image);
  HeapHarness h;
  h.surface.types = &types;
  Machine machine;
  const RunResult result = runProgram(machine, image, {}, 1000, h.surface);
  REQUIRE(result.status == RunStatus::Done);
  CHECK(result.result.asNumber() == 5.0f);
}

TEST_CASE("GET_FIELD reads nil for an absent name-keyed field") {
  ProgramBuilder b;
  b.poolString("Pair");
  b.poolString("x");
  b.structType(0, 1);
  b.beginFunction(0, 1)
      .instr(Op::STRUCT_NEW, 0, 0)
      .instr(Op::PUSH_CONST_STR, 1)
      .instr(Op::GET_FIELD)
      .instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  HeapHarness h;
  Machine machine;
  const RunResult result = runProgram(machine, image, {}, 1000, h.surface);
  REQUIRE(result.status == RunStatus::Done);
  CHECK(result.result.isNil());
}

namespace {

/** Atom id of the host-registered type whose fields a getter and a setter serve. */
constexpr uint32_t kHostNativeAtomId = wendoo::TARGET_TYPE_ATOM_BASE;

/** Atom id of the host-registered type whose values are managed heap structs. */
constexpr uint32_t kHostManagedAtomId = wendoo::TARGET_TYPE_ATOM_BASE + 1;

constexpr std::array<wendoo::RegisteredStructField, 2> kHostTypeFields{{{"x", 0}, {"y", 1}}};

constexpr std::array<wendoo::RegisteredStructFields, 2> kHostStructFields{{
    {kHostNativeAtomId, {kHostTypeFields.data(), kHostTypeFields.size()}},
    {kHostManagedAtomId, {kHostTypeFields.data(), kHostTypeFields.size()}},
}};

constexpr std::array<wendoo::RegisteredStructSlotCount, 1> kHostSlotCounts{
    {{kHostManagedAtomId, 2}}};

/** Field values of the one host object behind every native value. */
std::array<float, 2> gHostObject{};

Value hostObjectGetter(const wendoo::ExecutionContext&, const Value& /*source*/, uint32_t fieldId) {
  return Value::number(gHostObject[fieldId]);
}

bool hostObjectSetter(const Value& /*source*/, uint32_t fieldId, const Value& value) {
  gHostObject[fieldId] = value.asNumber();
  return true;
}

const std::array<wendoo::NativeStructTypeBinding, 1> kHostNativeBindings = {
    wendoo::NativeStructTypeBinding{kHostNativeAtomId, &hostObjectGetter, &hostObjectSetter}};

/** A heap-backed surface whose registry carries the two host-registered types. */
struct HostTypeHarness {
  explicit HostTypeHarness(const ProgramImage& image) : heap(arena, &image), types(image) {
    types.setNativeStructBindings({kHostNativeBindings.data(), kHostNativeBindings.size()});
    types.setRegisteredStructSlotCounts({kHostSlotCounts.data(), kHostSlotCounts.size()});
    types.setRegisteredStructFields({kHostStructFields.data(), kHostStructFields.size()});
    heap.setTypes(&types);
    surface.heap = &heap;
    surface.types = &types;
    surface.context = &ctx;
    gHostObject = {3.0f, 4.0f};
  }

  std::vector<uint8_t> storage = std::vector<uint8_t>(16 * 1024);
  RegionArena arena{Span<uint8_t>(storage.data(), storage.size())};
  wendoo::ManagedHeap heap;
  wendoo::TypeRegistry types;
  wendoo::ExecutionContext ctx;
  wendoo::RuntimeSurface surface;
};

/** A native value of the hooked type, as a host body builds one. */
const Value kHostNativeValue = Value::structValue(kHostNativeAtomId, 0);

/**
 * Builds a program whose strings are "x", "y" and "z", whose number is 9, and
 * whose type 0 is the managed host type. Function 0 reads the field named by
 * string `name` off its argument.
 */
void readFieldProgram(ProgramBuilder& b, int32_t name) {
  b.poolString("x").poolString("y").poolString("z").number(9.0f);
  b.atomType(static_cast<CoreTypeAtomId>(kHostManagedAtomId));
  b.beginFunction(1)
      .instr(Op::LOAD_LOCAL, 0)
      .instr(Op::PUSH_CONST_STR, name)
      .instr(Op::GET_FIELD)
      .instr(Op::RET);
}

/** As {@link readFieldProgram}, storing 9 in the field and returning the struct. */
void writeFieldProgram(ProgramBuilder& b, int32_t name) {
  b.poolString("x").poolString("y").poolString("z").number(9.0f);
  b.atomType(static_cast<CoreTypeAtomId>(kHostManagedAtomId));
  b.beginFunction(1)
      .instr(Op::LOAD_LOCAL, 0)
      .instr(Op::PUSH_CONST_STR, name)
      .instr(Op::PUSH_CONST_NUM, 0)
      .instr(Op::SET_FIELD)
      .instr(Op::RET);
}

/** A managed struct carrying `typeId`, its two slots holding 5 and 6. */
Value newHostStruct(HostTypeHarness& h, uint32_t typeId) {
  Value value;
  REQUIRE(h.heap.newStruct(typeId, 2, nullptr, value));
  h.heap.structSet(h.heap.structOf(value), 0, Value::number(5.0f));
  h.heap.structSet(h.heap.structOf(value), 1, Value::number(6.0f));
  return value;
}

} // namespace

TEST_CASE("GET_FIELD resolves a name on a native-backed host struct through its getter") {
  ProgramBuilder b;
  readFieldProgram(b, 1);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);
  HostTypeHarness h(image);
  Machine machine;
  const RunResult result = runProgram(machine, image, {&kHostNativeValue, 1}, 100, h.surface);
  REQUIRE(result.status == RunStatus::Done);
  CHECK(result.result.asNumber() == 4.0f);
}

TEST_CASE("GET_FIELD resolves a name on a managed struct of a host-registered type") {
  ProgramBuilder b;
  readFieldProgram(b, 1);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);
  HostTypeHarness h(image);
  // The value carries the type's table index, or its atom id when a host builds
  // it for a program whose type table lacks the type.
  for (const uint32_t typeId : {0u, kHostManagedAtomId}) {
    CAPTURE(typeId);
    const Value source = newHostStruct(h, typeId);
    CHECK(h.types.isManagedStructType(typeId));
    Machine machine;
    const RunResult result = runProgram(machine, image, {&source, 1}, 100, h.surface);
    REQUIRE(result.status == RunStatus::Done);
    CHECK(result.result.asNumber() == 6.0f);
  }
}

TEST_CASE("SET_FIELD resolves a name on a managed struct of a host-registered type") {
  ProgramBuilder b;
  writeFieldProgram(b, 1);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);
  HostTypeHarness h(image);
  const Value source = newHostStruct(h, 0);
  Machine machine;
  const RunResult result = runProgram(machine, image, {&source, 1}, 100, h.surface);
  REQUIRE(result.status == RunStatus::Done);
  CHECK(h.heap.structGet(h.heap.structOf(source), 0).asNumber() == 5.0f);
  CHECK(h.heap.structGet(h.heap.structOf(source), 1).asNumber() == 9.0f);
}

TEST_CASE("SET_FIELD resolves a name on a native-backed host struct through its setter") {
  ProgramBuilder b;
  writeFieldProgram(b, 1);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);
  HostTypeHarness h(image);
  Machine machine;
  const RunResult result = runProgram(machine, image, {&kHostNativeValue, 1}, 100, h.surface);
  REQUIRE(result.status == RunStatus::Done);
  CHECK(gHostObject[0] == 3.0f);
  CHECK(gHostObject[1] == 9.0f);
}

TEST_CASE("an unknown name on a host-registered type reads nil until an added field holds it") {
  ProgramBuilder reader;
  readFieldProgram(reader, 2);
  std::vector<uint8_t> readerStorage(16 * 1024);
  const ProgramImage readerImage = reader.build(readerStorage);
  HostTypeHarness h(readerImage);
  const Value source = newHostStruct(h, 0);
  Machine readMachine;
  const RunResult read = runProgram(readMachine, readerImage, {&source, 1}, 100, h.surface);
  REQUIRE(read.status == RunStatus::Done);
  CHECK(read.result.isNil());

  ProgramBuilder writer;
  writeFieldProgram(writer, 2);
  std::vector<uint8_t> writerStorage(16 * 1024);
  const ProgramImage writerImage = writer.build(writerStorage);
  Machine writeMachine;
  const RunResult written = runProgram(writeMachine, writerImage, {&source, 1}, 100, h.surface);
  REQUIRE(written.status == RunStatus::Done);
  CHECK(h.heap.structGet(h.heap.structOf(source), 0).asNumber() == 5.0f);
  CHECK(h.heap.structGet(h.heap.structOf(source), 1).asNumber() == 6.0f);
  Machine rereadMachine;
  const RunResult reread = runProgram(rereadMachine, readerImage, {&source, 1}, 100, h.surface);
  REQUIRE(reread.status == RunStatus::Done);
  CHECK(reread.result.asNumber() == 9.0f);
}

namespace {

/** String-table indices of {@link AddedFieldHarness}'s names. */
enum AddedName : uint32_t { kNameA, kNameB, kNameTag, kNameNote, kNameX, kNameY };

/** Function ids of {@link AddedFieldHarness}'s program; each applies one opcode to its arguments.
 */
enum AddedOp : uint32_t {
  /** (struct, name, value) -> struct */
  kOpSetField,
  /** (struct, name) -> value */
  kOpGetField,
  /** (struct, value) -> struct, storing to field id 0 */
  kOpStructSetField,
  /** (value) -> whether it is a `Pair` */
  kOpIsPair,
  /** (value) -> value, stored to and read back from variable 0 */
  kOpStoreVariable,
  /** (struct, name) -> the struct but that field, of the struct's own type */
  kOpCopyExcept,
  /** (struct, name) -> the struct but that field, as a `Tagged` */
  kOpCopyExceptAsTagged,
  /** (struct, name, name) -> the struct but those fields, of the struct's own type */
  kOpCopyExceptTwo,
  /** () -> a struct of no type */
  kOpNewUntyped,
};

/** Type-table index of the program's `Pair` struct type, with fields `a` and `b`. */
constexpr uint32_t kPairTypeIdx = 0;

/** Type-table index of the program's `Tagged` struct type, with the field `tag`. */
constexpr uint32_t kTaggedTypeIdx = 1;

/** Type-table index of the managed host-registered type, with fields `x` and `y`. */
constexpr uint32_t kHostManagedTypeIdx = 2;

/** A field as {@link AddedFieldHarness::addedOf} lists it. */
using NamedNumber = std::pair<std::string, float>;

/** Runs single opcodes over struct values of program-local and host-registered types. */
struct AddedFieldHarness {
  AddedFieldHarness() : image(buildImage()), h(image) { REQUIRE(h.ctx.bindSlots(h.arena, 1, 0)); }

  const ProgramImage& buildImage() {
    const int32_t noType = static_cast<int32_t>(kNoTypeIdx);
    b.poolString("a").poolString("b").poolString("tag").poolString("note");
    b.poolString("x").poolString("y").poolString("Pair").poolString("Tagged");
    b.structType(6, 2, {{kNameA, 0}, {kNameB, 1}});
    b.structType(7, 1, {{kNameTag, 0}});
    b.atomType(static_cast<CoreTypeAtomId>(kHostManagedAtomId));
    b.brainVariable(0);
    begin(3).instr(Op::SET_FIELD).instr(Op::RET);
    begin(2).instr(Op::GET_FIELD).instr(Op::RET);
    begin(2).instr(Op::STRUCT_SET_FIELD, 0).instr(Op::RET);
    begin(1).instr(Op::INSTANCE_OF, kPairTypeIdx).instr(Op::RET);
    begin(1).instr(Op::STORE_VAR_SLOT, 0).instr(Op::LOAD_VAR_SLOT, 0).instr(Op::RET);
    begin(2).instr(Op::STRUCT_COPY_EXCEPT, 1, noType).instr(Op::RET);
    begin(2).instr(Op::STRUCT_COPY_EXCEPT, 1, kTaggedTypeIdx).instr(Op::RET);
    begin(3).instr(Op::STRUCT_COPY_EXCEPT, 2, noType).instr(Op::RET);
    begin(0).instr(Op::STRUCT_NEW, 0, noType).instr(Op::RET);
    built = b.build(imageStorage);
    return built;
  }

  /** Opens a function that pushes its `params` arguments in order. */
  ProgramBuilder& begin(uint32_t params) {
    b.beginFunction(params);
    for (uint32_t i = 0; i < params; i++) {
      b.instr(Op::LOAD_LOCAL, static_cast<int32_t>(i));
    }
    return b;
  }

  RunResult run(AddedOp op, const std::vector<Value>& args) {
    Machine machine;
    REQUIRE(startExecution(machine.state, image, op, {args.data(), args.size()}).isOk());
    machine.state.budget = 100;
    return runExecution(machine.state, image, h.surface);
  }

  Value eval(AddedOp op, const std::vector<Value>& args) {
    const RunResult result = run(op, args);
    REQUIRE(result.status == RunStatus::Done);
    return result.result;
  }

  static Value name(AddedName index) { return Value::borrowedString(index); }

  void set(const Value& target, AddedName field, const Value& value) {
    const Value result = eval(kOpSetField, {target, name(field), value});
    CHECK(result.structHandle() == target.structHandle());
  }

  Value get(const Value& source, AddedName field) {
    return eval(kOpGetField, {source, name(field)});
  }

  /** A managed struct of two slots, holding 5 and 6. */
  Value newPair(uint32_t typeId = kPairTypeIdx) { return newHostStruct(h, typeId); }

  Value slot(const Value& value, uint32_t fieldId) const {
    return h.heap.structGet(h.heap.structOf(value), fieldId);
  }

  /** The added fields of `value`, each of which must hold a number, in order. */
  std::vector<NamedNumber> addedOf(const Value& value) const {
    std::vector<NamedNumber> fields;
    const wendoo::MapObject* added = h.heap.structAdded(h.heap.structOf(value));
    for (uint32_t i = 0; added != nullptr && i < added->size; i++) {
      const char* bytes = nullptr;
      uint32_t length = 0;
      REQUIRE(h.heap.keyStringContent(added->entries[i].key, bytes, length));
      REQUIRE(added->entries[i].value.isNumber());
      fields.emplace_back(std::string(bytes, length), added->entries[i].value.asNumber());
    }
    return fields;
  }

  ProgramBuilder b;
  std::vector<uint8_t> imageStorage = std::vector<uint8_t>(16 * 1024);
  ProgramImage built;
  const ProgramImage& image;
  HostTypeHarness h;
};

/** Roots holding one value. */
struct SingleRoot : wendoo::GcRoots {
  Value value;

  void enumerateRoots(wendoo::GcMarker& marker) override { marker.mark(value); }
};

} // namespace

TEST_CASE("SET_FIELD of a name the type lacks adds a field, replaced in place by a later store") {
  AddedFieldHarness f;
  const Value pair = f.newPair();
  CHECK(f.get(pair, kNameTag).isNil());
  f.set(pair, kNameTag, Value::number(1.0f));
  f.set(pair, kNameNote, Value::number(2.0f));
  f.set(pair, kNameTag, Value::number(3.0f));
  CHECK(f.get(pair, kNameTag).asNumber() == 3.0f);
  CHECK(f.addedOf(pair) == std::vector<NamedNumber>{{"tag", 3.0f}, {"note", 2.0f}});
  CHECK(f.slot(pair, 0).asNumber() == 5.0f);

  // A stored nil keeps the field, which reads nil and still counts.
  f.set(pair, kNameTag, kNilValue);
  CHECK(f.get(pair, kNameTag).isNil());
  StringTextSink sink;
  wendoo::ObservableTraceWriter writer(sink, f.image);
  writer.setHeap(&f.h.heap);
  writer.hostActionCall(1, 0, {}, pair);
  CHECK(sink.text() == "mctrace 3\nprofile 0\nprecision f32\n"
                       "action 1 site 0 args 0 result struct 2 added 2 number 40a00000"
                       " number 40c00000 \"tag\" nil \"note\" number 40000000\n");
}

TEST_CASE("a declared field takes precedence over an added field of its name") {
  AddedFieldHarness f;
  const Value pair = f.newPair();
  const wendoo::MapKey nameA{false, false, 0.0f, kNameA};
  REQUIRE(f.h.heap.structSetAdded(f.h.heap.structOf(pair), nameA, Value::number(99.0f), nullptr));
  CHECK(f.get(pair, kNameA).asNumber() == 5.0f);
  f.set(pair, kNameA, Value::number(7.0f));
  CHECK(f.slot(pair, 0).asNumber() == 7.0f);
  CHECK(f.addedOf(pair) == std::vector<NamedNumber>{{"a", 99.0f}});

  const Value copy = f.eval(kOpCopyExcept, {pair, f.name(kNameB)});
  CHECK(f.slot(copy, 0).asNumber() == 7.0f);
  CHECK(f.addedOf(copy).empty());
}

TEST_CASE("a native-backed value takes no added field") {
  AddedFieldHarness f;
  const RunResult stored =
      f.run(kOpSetField, {kHostNativeValue, f.name(kNameTag), Value::number(1.0f)});
  REQUIRE(stored.status == RunStatus::Fault);
  CHECK(stored.error == ErrorCode::ScriptError);
  CHECK(gHostObject == std::array<float, 2>{3.0f, 4.0f});
  CHECK(f.get(kHostNativeValue, kNameTag).isNil());
}

TEST_CASE("added fields are outside STRUCT_SET_FIELD, truthiness and INSTANCE_OF") {
  AddedFieldHarness f;
  const Value pair = f.newPair();
  f.set(pair, kNameTag, Value::number(1.0f));
  f.eval(kOpStructSetField, {pair, Value::number(8.0f)});
  CHECK(f.slot(pair, 0).asNumber() == 8.0f);
  CHECK(f.addedOf(pair) == std::vector<NamedNumber>{{"tag", 1.0f}});
  CHECK(isTruthy(pair, f.image, &f.h.heap, &f.h.types));
  CHECK(pair.typeId() == kPairTypeIdx);
  CHECK(f.eval(kOpIsPair, {pair}).asBoolean());
}

TEST_CASE("STORE_VAR_SLOT carries added fields into the variable's copy") {
  AddedFieldHarness f;
  const Value pair = f.newPair();
  f.set(pair, kNameTag, Value::number(1.0f));
  const Value kept = f.eval(kOpStoreVariable, {pair});
  CHECK(kept.structHandle() != pair.structHandle());
  f.set(pair, kNameTag, Value::number(2.0f));
  CHECK(f.addedOf(kept) == std::vector<NamedNumber>{{"tag", 1.0f}});
}

TEST_CASE("STRUCT_COPY_EXCEPT copies a program struct's declared and added fields by name") {
  AddedFieldHarness f;
  const Value pair = f.newPair();
  f.set(pair, kNameNote, Value::number(1.0f));
  f.set(pair, kNameTag, Value::number(2.0f));

  const Value tagged = f.eval(kOpCopyExceptAsTagged, {pair, f.name(kNameX)});
  CHECK(tagged.typeId() == kTaggedTypeIdx);
  CHECK(f.slot(tagged, 0).asNumber() == 2.0f);
  CHECK(f.addedOf(tagged) == std::vector<NamedNumber>{{"a", 5.0f}, {"b", 6.0f}, {"note", 1.0f}});

  const Value untagged = f.eval(kOpCopyExceptAsTagged, {pair, f.name(kNameTag)});
  CHECK(f.slot(untagged, 0).isNil());

  const Value own = f.eval(kOpCopyExceptTwo, {pair, f.name(kNameA), f.name(kNameNote)});
  CHECK(own.typeId() == kPairTypeIdx);
  CHECK(f.slot(own, 0).isNil());
  CHECK(f.slot(own, 1).asNumber() == 6.0f);
  CHECK(f.addedOf(own) == std::vector<NamedNumber>{{"tag", 2.0f}});
}

TEST_CASE("STRUCT_COPY_EXCEPT copies a host-registered managed struct's fields by name") {
  AddedFieldHarness f;
  const Value source = f.newPair(kHostManagedTypeIdx);
  f.set(source, kNameNote, Value::number(1.0f));

  const Value tagged = f.eval(kOpCopyExceptAsTagged, {source, f.name(kNameX)});
  CHECK(tagged.typeId() == kTaggedTypeIdx);
  CHECK(f.slot(tagged, 0).isNil());
  CHECK(f.addedOf(tagged) == std::vector<NamedNumber>{{"y", 6.0f}, {"note", 1.0f}});

  const Value own = f.eval(kOpCopyExcept, {source, f.name(kNameX)});
  CHECK(own.typeId() == kHostManagedTypeIdx);
  CHECK(f.slot(own, 0).isNil());
  CHECK(f.slot(own, 1).asNumber() == 6.0f);
  CHECK(f.addedOf(own) == std::vector<NamedNumber>{{"note", 1.0f}});
}

TEST_CASE("STRUCT_COPY_EXCEPT of a native-backed source copies no field") {
  AddedFieldHarness f;
  const Value tagged = f.eval(kOpCopyExceptAsTagged, {kHostNativeValue, f.name(kNameX)});
  CHECK(tagged.typeId() == kTaggedTypeIdx);
  CHECK(f.slot(tagged, 0).isNil());
  CHECK(f.addedOf(tagged).empty());

  // With no result type the copy takes the source's own fields, and faults on
  // the first one that is not excluded.
  const Value own = f.eval(kOpCopyExceptTwo, {kHostNativeValue, f.name(kNameX), f.name(kNameY)});
  CHECK(f.get(own, kNameX).isNil());
  CHECK(f.addedOf(own).empty());
  const RunResult unexcluded = f.run(kOpCopyExcept, {kHostNativeValue, f.name(kNameX)});
  REQUIRE(unexcluded.status == RunStatus::Fault);
  CHECK(unexcluded.error == ErrorCode::ScriptError);
}

TEST_CASE("STRUCT_NEW with no type builds a traced struct that holds added fields") {
  AddedFieldHarness f;
  SingleRoot root;
  root.value = f.eval(kOpNewUntyped, {});
  REQUIRE(root.value.isStruct());
  const Value held = f.newPair();
  f.set(root.value, kNameTag, held);
  CHECK_FALSE(f.eval(kOpIsPair, {root.value}).asBoolean());

  f.h.heap.collect(root);
  CHECK(f.h.heap.liveStructCount() == 2u);
  CHECK(f.get(root.value, kNameTag).structHandle() == held.structHandle());
}

TEST_CASE("SET_FIELD stores a struct value itself, not a copy") {
  ProgramBuilder b;
  b.poolString("Pair").poolString("next");
  b.structType(0, 1, {{1, 0}});
  // p.next = p, then return p.next.
  b.beginFunction(0, 1)
      .instr(Op::STRUCT_NEW, 0, 0)
      .instr(Op::STORE_LOCAL, 0)
      .instr(Op::LOAD_LOCAL, 0)
      .instr(Op::PUSH_CONST_STR, 1)
      .instr(Op::LOAD_LOCAL, 0)
      .instr(Op::SET_FIELD)
      .instr(Op::PUSH_CONST_STR, 1)
      .instr(Op::GET_FIELD)
      .instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);
  wendoo::TypeRegistry types(image);
  HeapHarness h;
  h.surface.types = &types;
  Machine machine;
  const RunResult result = runProgram(machine, image, {}, 100, h.surface);
  REQUIRE(result.status == RunStatus::Done);
  REQUIRE(result.result.isStruct());
  CHECK(result.result.structHandle() == machine.localsStorage[0].structHandle());
}

TEST_CASE("INSTANCE_OF matches a struct of the operand type and rejects others") {
  ProgramBuilder b;
  b.poolString("Pair");
  b.structType(0, 1);
  b.number(3.0f);
  // A Pair value is an instance of type 0; a number is not.
  b.beginFunction().instr(Op::STRUCT_NEW, 0, 0).instr(Op::INSTANCE_OF, 0).instr(Op::RET);
  b.beginFunction().instr(Op::PUSH_CONST_NUM, 0).instr(Op::INSTANCE_OF, 0).instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  HeapHarness h;
  Machine matchMachine;
  REQUIRE(startExecution(matchMachine.state, image, 0, {}).isOk());
  matchMachine.state.budget = 100;
  const RunResult matched = runExecution(matchMachine.state, image, h.surface);
  REQUIRE(matched.status == RunStatus::Done);
  CHECK(matched.result.asBoolean());

  HeapHarness h2;
  Machine missMachine;
  REQUIRE(startExecution(missMachine.state, image, 1, {}).isOk());
  missMachine.state.budget = 100;
  const RunResult missed = runExecution(missMachine.state, image, h2.surface);
  REQUIRE(missed.status == RunStatus::Done);
  CHECK_FALSE(missed.result.asBoolean());
}

TEST_CASE("INSTANCE_OF matches a host-built struct by the type atom its value carries") {
  const uint32_t kDeviceAtom = wendoo::TARGET_TYPE_ATOM_BASE;
  const uint32_t kContextAtom = static_cast<uint32_t>(CoreTypeAtomId::BrainContext);
  ProgramBuilder b;
  b.poolString("Pair");
  b.structType(0, 1);
  b.atomType(static_cast<CoreTypeAtomId>(kDeviceAtom));
  b.atomType(static_cast<CoreTypeAtomId>(kDeviceAtom + 1));
  b.atomType(CoreTypeAtomId::BrainContext);
  for (int32_t typeIdx = 0; typeIdx < 4; typeIdx++) {
    b.beginFunction(1).instr(Op::LOAD_LOCAL, 0).instr(Op::INSTANCE_OF, typeIdx).instr(Op::RET);
  }
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  struct Row {
    uint32_t valueTypeId;
    uint32_t matchingTypeIdx;
  };
  // The last value's type is in no entry of the table, so it matches none.
  const Row rows[] = {{0, 0},
                      {1, 1},
                      {kDeviceAtom, 1},
                      {kDeviceAtom + 1, 2},
                      {wendoo::kCoreContextValueTypeIdBase + kContextAtom, 3},
                      {kNoTypeIdx, kNoTypeIdx}};
  for (const Row& row : rows) {
    const Value operand = Value::structValue(row.valueTypeId, 0);
    for (uint32_t typeIdx = 0; typeIdx < 4; typeIdx++) {
      CAPTURE(row.valueTypeId);
      CAPTURE(typeIdx);
      HeapHarness h;
      Machine machine;
      REQUIRE(startExecution(machine.state, image, typeIdx, Span<const Value>(&operand, 1)).isOk());
      machine.state.budget = 100;
      const RunResult result = runExecution(machine.state, image, h.surface);
      REQUIRE(result.status == RunStatus::Done);
      CHECK(result.result.asBoolean() == (typeIdx == row.matchingTypeIdx));
    }
  }
}

TEST_CASE("INSTANCE_OF with an out-of-range type index faults ScriptError") {
  ProgramBuilder b;
  b.valueNil();
  b.beginFunction().instr(Op::PUSH_CONST_VAL, 0).instr(Op::INSTANCE_OF, 5).instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  Machine machine;
  const RunResult result = runProgram(machine, image);
  REQUIRE(result.status == RunStatus::Fault);
  CHECK(result.error == ErrorCode::ScriptError);
}

TEST_CASE("CALL invokes a function and RET resumes the caller") {
  ProgramBuilder b;
  b.number(21.0f);
  // func 0: CALL func 1 with one arg (21); func 1 returns its param.
  b.beginFunction(0, 0).instr(Op::PUSH_CONST_NUM, 0).instr(Op::CALL, 1, 1).instr(Op::RET);
  b.beginFunction(1, 1).instr(Op::LOAD_LOCAL, 0).instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  Machine machine;
  const RunResult result = runProgram(machine, image);
  REQUIRE(result.status == RunStatus::Done);
  CHECK(result.result.asNumber() == 21.0f);
}

TEST_CASE("CALL with an argc that mismatches numParams faults ScriptError") {
  ProgramBuilder b;
  b.number(1.0f);
  b.beginFunction(0, 0).instr(Op::PUSH_CONST_NUM, 0).instr(Op::CALL, 1, 1).instr(Op::RET);
  b.beginFunction(2, 2).instr(Op::LOAD_LOCAL, 0).instr(Op::RET); // wants two params
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  Machine machine;
  const RunResult result = runProgram(machine, image);
  REQUIRE(result.status == RunStatus::Fault);
  CHECK(result.error == ErrorCode::ScriptError);
  CHECK(result.site.funcId == 0);
  CHECK(result.site.pc == 1); // the CALL site, recorded before any pc advance
}

TEST_CASE("a closure captures a value and CALL_INDIRECT loads it") {
  ProgramBuilder b;
  b.number(7.0f);
  // func 0: capture 7 into a closure over func 1, then call it with no args.
  b.beginFunction(0, 0)
      .instr(Op::PUSH_CONST_NUM, 0)
      .instr(Op::MAKE_CLOSURE, 1, 1)
      .instr(Op::CALL_INDIRECT, 0)
      .instr(Op::RET);
  b.beginFunction(0, 0).instr(Op::LOAD_CAPTURE, 0).instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  HeapHarness h;
  Machine machine;
  const RunResult result = runProgram(machine, image, {}, 1000, h.surface);
  REQUIRE(result.status == RunStatus::Done);
  CHECK(result.result.asNumber() == 7.0f);
}

TEST_CASE("CALL_INDIRECT_ARGS truncates surplus args and nil-pads missing ones") {
  ProgramBuilder b;
  b.number(3.0f).number(4.0f);
  // func 0: closure over func 1 (two params, returns the second); call it with
  // one arg, so the second param is nil-padded and returned.
  b.beginFunction(0, 0)
      .instr(Op::MAKE_CLOSURE, 1, 0)
      .instr(Op::PUSH_CONST_NUM, 0)
      .instr(Op::CALL_INDIRECT_ARGS, 1)
      .instr(Op::RET);
  b.beginFunction(2, 2).instr(Op::LOAD_LOCAL, 1).instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  HeapHarness h;
  Machine machine;
  const RunResult result = runProgram(machine, image, {}, 1000, h.surface);
  REQUIRE(result.status == RunStatus::Done);
  CHECK(result.result.isNil());
}

TEST_CASE("CALL_INDIRECT on a non-function value faults ScriptError") {
  ProgramBuilder b;
  b.number(5.0f);
  b.beginFunction(0, 0).instr(Op::PUSH_CONST_NUM, 0).instr(Op::CALL_INDIRECT, 0).instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  HeapHarness h;
  Machine machine;
  const RunResult result = runProgram(machine, image, {}, 1000, h.surface);
  REQUIRE(result.status == RunStatus::Fault);
  CHECK(result.error == ErrorCode::ScriptError);
}

namespace {

/** The numbers {@link callFunctionOne} pushes as the receiver and as the arguments. */
constexpr float kReceiver = 100.0f;
constexpr std::array<float, 3> kCallArgs = {10.0f, 20.0f, 30.0f};

/**
 * Runs a program whose function 0 calls function 1 through `op` with the first
 * `argc` of {@link kCallArgs}, below which `CALL_MEMBER_ARGS` finds
 * {@link kReceiver}, and returns the call's result. Function 1 has `numParams`
 * parameters, takes a receiver when `takesReceiver` is set, and returns its
 * local `local`, or nil when it has no parameter.
 */
RunResult callFunctionOne(Op op, uint32_t argc, bool takesReceiver, uint32_t numParams,
                          int32_t local) {
  ProgramBuilder b;
  b.valueFunction(1).valueNil().number(kReceiver);
  b.beginFunction().instr(Op::PUSH_CONST_VAL, 0);
  if (op == Op::CALL_MEMBER_ARGS) {
    b.instr(Op::PUSH_CONST_NUM, 0);
  }
  for (uint32_t i = 0; i < argc; i++) {
    b.number(kCallArgs[i]).instr(Op::PUSH_CONST_NUM, static_cast<int32_t>(i + 1));
  }
  b.instr(op, static_cast<int32_t>(argc)).instr(Op::RET);
  b.beginFunction(numParams);
  if (takesReceiver) {
    b.takesReceiver();
  }
  if (numParams == 0) {
    b.instr(Op::PUSH_CONST_VAL, 1).instr(Op::RET);
  } else {
    b.instr(Op::LOAD_LOCAL, local).instr(Op::RET);
  }
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);
  Machine machine;
  return runProgram(machine, image);
}

void checkNumber(const RunResult& result, float expected) {
  REQUIRE(result.status == RunStatus::Done);
  REQUIRE(result.result.isNumber());
  CHECK(result.result.asNumber() == expected);
}

void checkNil(const RunResult& result) {
  REQUIRE(result.status == RunStatus::Done);
  CHECK(result.result.isNil());
}

void checkFault(const RunResult& result, ErrorCode code) {
  REQUIRE(result.status == RunStatus::Fault);
  CHECK(result.error == code);
}

} // namespace

TEST_CASE("CALL_MEMBER_ARGS passes the receiver as parameter 0 of a callee that takes one") {
  checkNumber(callFunctionOne(Op::CALL_MEMBER_ARGS, 2, true, 3, 0), kReceiver);
  checkNumber(callFunctionOne(Op::CALL_MEMBER_ARGS, 2, true, 3, 1), kCallArgs[0]);
  checkNumber(callFunctionOne(Op::CALL_MEMBER_ARGS, 2, true, 3, 2), kCallArgs[1]);
}

TEST_CASE("CALL_MEMBER_ARGS drops the receiver for a callee that takes none") {
  checkNumber(callFunctionOne(Op::CALL_MEMBER_ARGS, 2, false, 2, 0), kCallArgs[0]);
  checkNumber(callFunctionOne(Op::CALL_MEMBER_ARGS, 2, false, 2, 1), kCallArgs[1]);
}

TEST_CASE("CALL_MEMBER_ARGS drops surplus arguments and passes nil for missing ones") {
  checkNumber(callFunctionOne(Op::CALL_MEMBER_ARGS, 3, true, 2, 0), kReceiver);
  checkNumber(callFunctionOne(Op::CALL_MEMBER_ARGS, 3, true, 2, 1), kCallArgs[0]);
  checkNumber(callFunctionOne(Op::CALL_MEMBER_ARGS, 1, true, 3, 1), kCallArgs[0]);
  checkNil(callFunctionOne(Op::CALL_MEMBER_ARGS, 1, true, 3, 2));
  checkNumber(callFunctionOne(Op::CALL_MEMBER_ARGS, 3, false, 1, 0), kCallArgs[0]);
  checkNumber(callFunctionOne(Op::CALL_MEMBER_ARGS, 1, false, 2, 0), kCallArgs[0]);
  checkNil(callFunctionOne(Op::CALL_MEMBER_ARGS, 1, false, 2, 1));
}

TEST_CASE("CALL_INDIRECT_ARGS passes nil as the receiver") {
  checkNil(callFunctionOne(Op::CALL_INDIRECT_ARGS, 2, true, 3, 0));
  checkNumber(callFunctionOne(Op::CALL_INDIRECT_ARGS, 2, true, 3, 1), kCallArgs[0]);
  checkNumber(callFunctionOne(Op::CALL_INDIRECT_ARGS, 2, true, 3, 2), kCallArgs[1]);
}

TEST_CASE("CALL_INDIRECT counts the parameters after the receiver, which is nil") {
  checkNil(callFunctionOne(Op::CALL_INDIRECT, 2, true, 3, 0));
  checkNumber(callFunctionOne(Op::CALL_INDIRECT, 2, true, 3, 1), kCallArgs[0]);
  checkFault(callFunctionOne(Op::CALL_INDIRECT, 3, true, 3, 0), ErrorCode::ScriptError);
  checkFault(callFunctionOne(Op::CALL_INDIRECT, 1, true, 3, 0), ErrorCode::ScriptError);
}

TEST_CASE("an indirect call of a receiver callee with no parameter faults ScriptError") {
  for (const Op op : {Op::CALL_INDIRECT, Op::CALL_INDIRECT_ARGS, Op::CALL_MEMBER_ARGS}) {
    CAPTURE(static_cast<int>(op));
    checkFault(callFunctionOne(op, 0, true, 0, 0), ErrorCode::ScriptError);
    checkNil(callFunctionOne(op, 0, false, 0, 0));
  }
}

TEST_CASE("CALL_MEMBER_ARGS passes the receiver itself, not a copy") {
  ProgramBuilder b;
  b.poolString("Pair").poolString("x");
  b.structType(0, 1, {{1, 0}});
  b.valueFunction(1).number(7.0f);
  // func 0: s = new Pair; member-call func 1 on s; return s.x.
  b.beginFunction(0, 1)
      .instr(Op::STRUCT_NEW, 0, 0)
      .instr(Op::STORE_LOCAL, 0)
      .instr(Op::PUSH_CONST_VAL, 0)
      .instr(Op::LOAD_LOCAL, 0)
      .instr(Op::CALL_MEMBER_ARGS, 0)
      .instr(Op::POP)
      .instr(Op::LOAD_LOCAL, 0)
      .instr(Op::PUSH_CONST_STR, 1)
      .instr(Op::GET_FIELD)
      .instr(Op::RET);
  // func 1: receiver.x = 7.
  b.beginFunction(1)
      .takesReceiver()
      .instr(Op::LOAD_LOCAL, 0)
      .instr(Op::PUSH_CONST_NUM, 0)
      .instr(Op::STRUCT_SET_FIELD, 0)
      .instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  wendoo::TypeRegistry types(image);
  HeapHarness h;
  h.surface.types = &types;
  Machine machine;
  checkNumber(runProgram(machine, image, {}, 1000, h.surface), 7.0f);
}

TEST_CASE("CALL passes its first argument as the receiver") {
  ProgramBuilder b;
  b.number(kReceiver).number(kCallArgs[0]);
  b.beginFunction()
      .instr(Op::PUSH_CONST_NUM, 0)
      .instr(Op::PUSH_CONST_NUM, 1)
      .instr(Op::CALL, 1, 2)
      .instr(Op::RET);
  b.beginFunction(2).takesReceiver().instr(Op::LOAD_LOCAL, 0).instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);
  Machine machine;
  checkNumber(runProgram(machine, image), kReceiver);
}

TEST_CASE("CALL_MEMBER_ARGS of a closure binds its captures and the receiver") {
  const auto callClosure = [](bool takesReceiver, Op load, int32_t index) {
    ProgramBuilder b;
    b.number(7.0f).number(kReceiver).number(kCallArgs[0]);
    // func 0: closure over func 1 capturing 7, called on kReceiver with one arg.
    b.beginFunction()
        .instr(Op::PUSH_CONST_NUM, 0)
        .instr(Op::MAKE_CLOSURE, 1, 1)
        .instr(Op::PUSH_CONST_NUM, 1)
        .instr(Op::PUSH_CONST_NUM, 2)
        .instr(Op::CALL_MEMBER_ARGS, 1)
        .instr(Op::RET);
    b.beginFunction(takesReceiver ? 2 : 1);
    if (takesReceiver) {
      b.takesReceiver();
    }
    b.instr(load, index).instr(Op::RET);
    std::vector<uint8_t> storage(16 * 1024);
    const ProgramImage image = b.build(storage);
    HeapHarness h;
    Machine machine;
    return runProgram(machine, image, {}, 1000, h.surface);
  };
  checkNumber(callClosure(true, Op::LOAD_CAPTURE, 0), 7.0f);
  checkNumber(callClosure(true, Op::LOAD_LOCAL, 0), kReceiver);
  checkNumber(callClosure(true, Op::LOAD_LOCAL, 1), kCallArgs[0]);
  checkNumber(callClosure(false, Op::LOAD_CAPTURE, 0), 7.0f);
  checkNumber(callClosure(false, Op::LOAD_LOCAL, 0), kCallArgs[0]);
}

TEST_CASE("LOAD_CAPTURE in a frame with no captures faults ScriptError") {
  ProgramBuilder b;
  b.beginFunction(0, 0).instr(Op::LOAD_CAPTURE, 0).instr(Op::RET);
  std::vector<uint8_t> storage(16 * 1024);
  const ProgramImage image = b.build(storage);

  HeapHarness h;
  Machine machine;
  const RunResult result = runProgram(machine, image, {}, 1000, h.surface);
  REQUIRE(result.status == RunStatus::Fault);
  CHECK(result.error == ErrorCode::ScriptError);
}

// ---- HOST_CALL opcode dispatch (the core host-function library) ----

TEST_CASE("HOST_CALL dispatches a core numeric operator body") {
  ProgramBuilder b;
  b.number(2.0f).number(3.0f);
  b.beginFunction()
      .instr(Op::PUSH_CONST_NUM, 0)
      .instr(Op::PUSH_CONST_NUM, 1)
      .instr(Op::HOST_CALL, static_cast<int32_t>(wendoo::CoreFuncId::OpAddNumber), 2, 0)
      .instr(Op::RET);
  std::vector<uint8_t> storage(8 * 1024);
  const ProgramImage image = b.build(storage);

  Machine machine;
  const RunResult result = runProgram(machine, image);
  REQUIRE(result.status == RunStatus::Done);
  CHECK(result.result.asNumber() == 5.0f);
}

TEST_CASE("HOST_CALL produces a managed string from a core string body") {
  ProgramBuilder b;
  b.poolString("a").poolString("b");
  b.beginFunction()
      .instr(Op::PUSH_CONST_STR, 0)
      .instr(Op::PUSH_CONST_STR, 1)
      .instr(Op::HOST_CALL, static_cast<int32_t>(wendoo::CoreFuncId::OpAddString), 2, 0)
      .instr(Op::RET);
  std::vector<uint8_t> storage(8 * 1024);
  const ProgramImage image = b.build(storage);

  std::vector<uint8_t> heapStorage(64 * 1024);
  RegionArena arena(Span<uint8_t>(heapStorage.data(), heapStorage.size()));
  // The heap resolves the borrowed operands' content through the program.
  wendoo::ManagedHeap heap(arena, &image);
  wendoo::RuntimeSurface surface{nullptr, {}, nullptr, &heap};

  Machine machine;
  const RunResult result = runProgram(machine, image, {}, 1000, surface);
  REQUIRE(result.status == RunStatus::Done);
  REQUIRE(result.result.isManagedString());
  const char* bytes = nullptr;
  uint32_t length = 0;
  REQUIRE(heap.stringContent(result.result, bytes, length));
  CHECK(std::string(bytes, length) == "ab");
}

namespace {

/**
 * A program that applies one core function, `$$conv_enum_to_value` unless given
 * another, to its arguments. Its type table holds a number-valued enum and a
 * string-valued one.
 */
struct EnumToValueHarness {
  /** Type-table index of the enum whose symbols are valued 0, 0.1 and 2. */
  static constexpr uint32_t kNumericType = 0;
  /** Type-table index of the enum whose symbols are valued "", "0" and "ready". */
  static constexpr uint32_t kStringType = 1;
  /** Number of symbols each enum declares. */
  static constexpr uint32_t kSymbolCount = 3;

  explicit EnumToValueHarness(wendoo::CoreFuncId func = wendoo::CoreFuncId::ConvEnumToValue,
                              uint32_t argc = 1) {
    builder.poolString("Mode").poolString("A").poolString("B").poolString("C");
    builder.poolString("Label").poolString("").poolString("0").poolString("ready");
    builder.numericEnumType(0, {{1, 0.0f}, {2, 0.1f}, {3, 2.0f}});
    builder.enumType(4, {{1, 5}, {2, 6}, {3, 7}});
    builder.beginFunction(argc);
    for (uint32_t i = 0; i < argc; i++) {
      builder.instr(Op::LOAD_LOCAL, i);
    }
    builder.instr(Op::HOST_CALL, static_cast<int32_t>(func), argc, 0).instr(Op::RET);
    image = builder.build(imageStorage);
  }

  /** Runs the program on `operands`. */
  RunResult run(Span<const Value> operands) {
    Machine machine;
    return runProgram(machine, image, operands, 1000, surface);
  }

  /** Runs the program on `operand`. */
  RunResult run(const Value& operand) { return run(Span<const Value>(&operand, 1)); }

  /** Runs the program on `operand` and requires a string result, returning its content. */
  std::string runString(const Value& operand) {
    const RunResult result = run(operand);
    REQUIRE(result.status == RunStatus::Done);
    REQUIRE(result.result.isString());
    const char* bytes = nullptr;
    uint32_t length = 0;
    REQUIRE(heap.stringContent(result.result, bytes, length));
    return std::string(bytes, length);
  }

  /** Runs the program on `operand` and requires a number result, returning it. */
  float runNumber(const Value& operand) {
    const RunResult result = run(operand);
    REQUIRE(result.status == RunStatus::Done);
    REQUIRE(result.result.isNumber());
    return result.result.asNumber();
  }

  ProgramBuilder builder;
  std::vector<uint8_t> imageStorage = std::vector<uint8_t>(8 * 1024);
  ProgramImage image{};
  std::vector<uint8_t> heapStorage = std::vector<uint8_t>(16 * 1024);
  RegionArena arena{Span<uint8_t>(heapStorage.data(), heapStorage.size())};
  wendoo::ManagedHeap heap{arena, &image};
  wendoo::TypeRegistry types{image};
  wendoo::RuntimeSurface surface{nullptr, {}, nullptr, &heap, nullptr, nullptr, &types};
};

} // namespace

TEST_CASE("ConvEnumToValue gives a number-valued member's number") {
  EnumToValueHarness h;
  CHECK(h.runNumber(Value::enumSymbol(EnumToValueHarness::kNumericType, 0)) == 0.0f);
}

TEST_CASE("ConvEnumToValue gives a number at binary32 precision") {
  EnumToValueHarness h;
  CHECK(h.runNumber(Value::enumSymbol(EnumToValueHarness::kNumericType, 1)) == 0.1f);
}

TEST_CASE("ConvEnumToValue gives a string-valued member's empty string") {
  EnumToValueHarness h;
  CHECK(h.runString(Value::enumSymbol(EnumToValueHarness::kStringType, 0)) == "");
}

TEST_CASE("ConvEnumToValue gives a string-valued member's digit string as a string") {
  EnumToValueHarness h;
  CHECK(h.runString(Value::enumSymbol(EnumToValueHarness::kStringType, 1)) == "0");
}

TEST_CASE("ConvEnumToValue resolves members through the loaded program's type table") {
  EnumToValueHarness h;
  CHECK(h.runNumber(Value::enumSymbol(EnumToValueHarness::kNumericType, 2)) == 2.0f);
  CHECK(h.runString(Value::enumSymbol(EnumToValueHarness::kStringType, 2)) == "ready");
}

TEST_CASE("the enum conversions pass a number or a string through") {
  EnumToValueHarness toValue;
  CHECK(toValue.runNumber(Value::number(-2.5f)) == -2.5f);
  CHECK(toValue.runString(Value::borrowedString(1)) == "A");
  EnumToValueHarness toNumber(wendoo::CoreFuncId::ConvEnumToNumber);
  CHECK(toNumber.runNumber(Value::number(-2.5f)) == -2.5f);
  EnumToValueHarness toString(wendoo::CoreFuncId::ConvEnumToString);
  CHECK(toString.runString(Value::number(-2.5f)) == "-2.5");
  CHECK(toString.runString(Value::borrowedString(1)) == "A");
}

TEST_CASE("the enum conversions fault ScriptError on an operand of any other kind") {
  for (const wendoo::CoreFuncId func :
       {wendoo::CoreFuncId::ConvEnumToString, wendoo::CoreFuncId::ConvEnumToNumber,
        wendoo::CoreFuncId::ConvEnumToValue}) {
    EnumToValueHarness h(func);
    for (const Value& operand : {kNilValue, kTrueValue}) {
      CAPTURE(static_cast<int>(func));
      CAPTURE(static_cast<int>(operand.tag()));
      const RunResult result = h.run(operand);
      REQUIRE(result.status == RunStatus::Fault);
      CHECK(result.error == ErrorCode::ScriptError);
    }
  }
}

TEST_CASE("ConvEnumToNumber faults ScriptError on a string and on a string-valued member") {
  EnumToValueHarness h(wendoo::CoreFuncId::ConvEnumToNumber);
  for (const Value& operand :
       {Value::borrowedString(6), Value::enumSymbol(EnumToValueHarness::kStringType, 1)}) {
    CAPTURE(static_cast<int>(operand.tag()));
    const RunResult result = h.run(operand);
    REQUIRE(result.status == RunStatus::Fault);
    CHECK(result.error == ErrorCode::ScriptError);
  }
}

TEST_CASE("the enum comparisons take a number or a string for the member it is the value of") {
  const Value tenth = Value::enumSymbol(EnumToValueHarness::kNumericType, 1);
  const Value digit = Value::enumSymbol(EnumToValueHarness::kStringType, 1);
  const float nan = std::numeric_limits<float>::quiet_NaN();
  struct Row {
    Value a;
    Value b;
    bool equal;
    bool notEqual;
  };
  const Row rows[] = {
      {tenth, Value::number(0.1f), true, false},
      {Value::number(2.0f), tenth, false, true},
      {digit, Value::borrowedString(6), true, false},
      {Value::borrowedString(7), digit, false, true},
      // A number and a string are never equal, the digits of one included.
      {digit, Value::number(0.0f), false, true},
      // Members of two types are no operands of one comparison, whatever their values.
      {tenth, digit, false, false},
      {tenth, Value::number(nan), false, false},
      {Value::number(nan), Value::number(nan), false, false},
      {tenth, kNilValue, false, false},
      {kTrueValue, tenth, false, false},
      {tenth, Value::enumSymbol(EnumToValueHarness::kNumericType, 2), false, true},
  };
  EnumToValueHarness equal(wendoo::CoreFuncId::OpEqualToEnum, 2);
  EnumToValueHarness notEqual(wendoo::CoreFuncId::OpNotEqualToEnum, 2);
  for (size_t i = 0; i < std::size(rows); i++) {
    CAPTURE(i);
    const Value operands[] = {rows[i].a, rows[i].b};
    const RunResult eq = equal.run(Span<const Value>(operands, 2));
    REQUIRE(eq.status == RunStatus::Done);
    CHECK(eq.result.asBoolean() == rows[i].equal);
    const RunResult ne = notEqual.run(Span<const Value>(operands, 2));
    REQUIRE(ne.status == RunStatus::Done);
    CHECK(ne.result.asBoolean() == rows[i].notEqual);
  }
}

TEST_CASE("ConvEnumToValue of a member the enum lacks faults ScriptError") {
  EnumToValueHarness h;
  for (const uint32_t typeIdx :
       {EnumToValueHarness::kNumericType, EnumToValueHarness::kStringType}) {
    CAPTURE(typeIdx);
    const RunResult result = h.run(Value::enumSymbol(typeIdx, EnumToValueHarness::kSymbolCount));
    REQUIRE(result.status == RunStatus::Fault);
    CHECK(result.error == ErrorCode::ScriptError);
  }
}

TEST_CASE("HOST_CALL draws MathRandom from the VM-global RNG") {
  ProgramBuilder b;
  b.beginFunction()
      .instr(Op::HOST_CALL, static_cast<int32_t>(wendoo::CoreFuncId::MathRandom), 0, 0)
      .instr(Op::RET);
  std::vector<uint8_t> storage(8 * 1024);
  const ProgramImage image = b.build(storage);

  wendoo::VmRng rng;
  wendoo::RuntimeSurface surface;
  surface.rng = &rng;

  wendoo::VmRng expected;
  const float expectedDraw = expected.next();

  Machine machine;
  const RunResult result = runProgram(machine, image, {}, 1000, surface);
  REQUIRE(result.status == RunStatus::Done);
  CHECK(result.result.asNumber() == expectedDraw);
}

TEST_CASE("ContextSetWhenResult stores the rule's WHEN result and does nothing outside a rule") {
  for (const bool isRule : {true, false}) {
    CAPTURE(isRule);
    ProgramBuilder b;
    b.number(6.0f);
    b.beginFunction()
        .instr(Op::PUSH_CONST_NUM, 0)
        .instr(Op::HOST_CALL, static_cast<int32_t>(wendoo::CoreFuncId::ContextSetWhenResult), 1, 0)
        .instr(Op::RET);
    if (isRule) {
      b.ruleFunc(0);
    }
    std::vector<uint8_t> storage(8 * 1024);
    const ProgramImage image = b.build(storage);

    HeapHarness h;
    wendoo::ExecutionContext ctx;
    h.surface.context = &ctx;
    Machine machine;
    const RunResult result = runProgram(machine, image, {}, 100, h.surface);
    REQUIRE(result.status == RunStatus::Done);
    CHECK(result.result.isNil());
    ctx.currentRuleFuncId = 0;
    const Value stored = wendoo::getWhenResult(ctx, h.heap);
    if (isRule) {
      CHECK(stored.asNumber() == 6.0f);
    } else {
      CHECK(stored.isNil());
    }
  }
}

TEST_CASE("HOST_CALL of a shaper's function id faults ScriptError") {
  ProgramBuilder b;
  b.valueBool(true);
  b.beginFunction()
      .instr(Op::PUSH_CONST_VAL, 0)
      .instr(Op::HOST_CALL, static_cast<int32_t>(wendoo::CoreFuncId::ShaperOnce), 1, 0)
      .instr(Op::RET);
  std::vector<uint8_t> storage(8 * 1024);
  const ProgramImage image = b.build(storage);

  HeapHarness h;
  wendoo::ExecutionContext ctx;
  h.surface.context = &ctx;
  Machine machine;
  const RunResult result = runProgram(machine, image, {}, 100, h.surface);
  REQUIRE(result.status == RunStatus::Fault);
  CHECK(result.error == ErrorCode::ScriptError);
}

TEST_CASE("a WHEN-side read of the WHEN result gets the enclosing rule's") {
  ProgramBuilder b;
  // Rule 0 reads the WHEN result inside its WHEN section; rule 1 encloses it.
  b.beginFunction()
      .instr(Op::WHEN_START)
      .instr(Op::HOST_CALL, static_cast<int32_t>(wendoo::CoreFuncId::ContextGetWhenResult), 0, 0)
      .instr(Op::RET);
  b.beginFunction().instr(Op::RET);
  b.ruleFunc(0).ruleFunc(1).ruleAncestor(0, 1);
  std::vector<uint8_t> storage(8 * 1024);
  const ProgramImage image = b.build(storage);

  HeapHarness h;
  wendoo::ExecutionContext ctx;
  ctx.ruleAncestors = image.ruleAncestors;
  h.surface.context = &ctx;
  const Value key = Value::number(wendoo::kWhenResultRuleVarKey);
  // Rule 0 holds a result from its last firing; rule 1 holds the one to read.
  ctx.currentRuleFuncId = 0;
  REQUIRE(wendoo::setRuleVariable(ctx, h.heap, nullptr, key, Value::number(1.0f)));
  ctx.currentRuleFuncId = 1;
  REQUIRE(wendoo::setRuleVariable(ctx, h.heap, nullptr, key, Value::number(2.0f)));
  ctx.currentRuleFuncId = kNoFuncId;

  Machine machine;
  const RunResult result = runProgram(machine, image, {}, 100, h.surface);
  REQUIRE(result.status == RunStatus::Done);
  CHECK(result.result.asNumber() == 2.0f);
}

TEST_CASE("HOST_CALL host-call failures are ScriptError; absent capabilities are HostError") {
  SUBCASE("a core funcId with no host-call body faults ScriptError (the host-failure code)") {
    // Context/sensor/actuator ids are not core host-call bodies; dispatching one
    // through HOST_CALL hits the unserviceable-id path.
    ProgramBuilder b;
    b.beginFunction()
        .instr(Op::HOST_CALL, static_cast<int32_t>(wendoo::CoreFuncId::SensorCurrentPage), 0, 0)
        .instr(Op::RET);
    std::vector<uint8_t> storage(8 * 1024);
    const ProgramImage image = b.build(storage);

    Machine machine;
    const RunResult result = runProgram(machine, image);
    REQUIRE(result.status == RunStatus::Fault);
    CHECK(result.error == ErrorCode::ScriptError);
  }

  SUBCASE("a target funcId has no registered body and faults ScriptError") {
    ProgramBuilder b;
    b.beginFunction()
        .instr(Op::HOST_CALL, static_cast<int32_t>(wendoo::TARGET_FUNC_ID_BASE), 0, 0)
        .instr(Op::RET);
    std::vector<uint8_t> storage(8 * 1024);
    const ProgramImage image = b.build(storage);

    Machine machine;
    const RunResult result = runProgram(machine, image);
    REQUIRE(result.status == RunStatus::Fault);
    CHECK(result.error == ErrorCode::ScriptError);
  }

  SUBCASE("a body whose capability is absent faults HostError") {
    // MathRandom needs the rng; a surface without one cannot service it.
    ProgramBuilder b;
    b.beginFunction()
        .instr(Op::HOST_CALL, static_cast<int32_t>(wendoo::CoreFuncId::MathRandom), 0, 0)
        .instr(Op::RET);
    std::vector<uint8_t> storage(8 * 1024);
    const ProgramImage image = b.build(storage);

    Machine machine;
    const RunResult result = runProgram(machine, image); // default surface: no rng
    REQUIRE(result.status == RunStatus::Fault);
    CHECK(result.error == ErrorCode::HostError);
  }
}
