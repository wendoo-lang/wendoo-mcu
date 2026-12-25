#include "doctest/doctest.h"

#include "conformance-profile.h"
#include "core/codec/program-reader.h"
#include "core/runtime/bytecode.h"
#include "core/runtime/core-func-id.h"
#include "core/runtime/core-host-actions.h"
#include "core/runtime/host-action.h"
#include "core/runtime/host-actions/core-host-action-bindings.h"
#include "core/runtime/host-actions/core-host-action-env.h"
#include "core/runtime/region-arena.h"
#include "fixture-paths.h"
#include "json.h"

#include <array>
#include <cstdint>
#include <fstream>
#include <string>
#include <vector>

using wendoo::ByteSpan;
using wendoo::CoreFuncId;
using wendoo::CoreHostActionEnv;
using wendoo::findHostActionById;
using wendoo::HostActionBinding;
using wendoo::kOperandSchema;
using wendoo::LoadError;
using wendoo::Op;
using wendoo::OpOperandSchema;
using wendoo::ProgramImage;
using wendoo::readProgramImage;
using wendoo::RegionArena;
using wendoo::Result;
using wendoo::Span;

namespace {

/**
 * Dispatch surface that realizes a {@link CoreFuncId}. Every contract core
 * function is reachable through exactly one of these; `Unsupported` is the
 * carve-out class (a lowering target that would fall to a `default ->
 * unsupported()` arm), which must stay empty.
 */
enum class CoreFuncDispatch : uint8_t {
  /** A `HOST_CALL` body in `callCoreHostFunction` (operators, conversions,
     builtins, math, string, list, map). */
  HostCall,
  /** The `HOST_CALL` context-variable path in vm.cpp (`ctx.brain` / `ctx.rule`
     get/set). */
  ContextVariable,
  /** The `HOST_CALL` when-result paths in vm.cpp (`ctx.getWhenResult` and the
     setter compiled rules call). */
  ContextWhenResult,
  /** A core host-action `fnId`: dispatched through the host-action table by
     `HOST_ACTION_CALL`. */
  HostAction,
  /** Not realized by any surface - the carve-out the gate forbids. */
  Unsupported,
};

// The explicit, reviewable classification manifest. A core function added to the
// contract without a dispatch arm falls through to `Unsupported`, failing the
// carve-out gate until it is implemented or consciously reclassified here.
CoreFuncDispatch coreFuncDispatch(CoreFuncId id) {
  switch (id) {
  case CoreFuncId::OpAndBoolean:
  case CoreFuncId::OpOrBoolean:
  case CoreFuncId::OpNotBoolean:
  case CoreFuncId::OpAddNumber:
  case CoreFuncId::OpSubtractNumber:
  case CoreFuncId::OpMultiplyNumber:
  case CoreFuncId::OpDivideNumber:
  case CoreFuncId::OpModuloNumber:
  case CoreFuncId::OpPowerNumber:
  case CoreFuncId::OpNegateNumber:
  case CoreFuncId::OpBitwiseAndNumber:
  case CoreFuncId::OpBitwiseOrNumber:
  case CoreFuncId::OpBitwiseXorNumber:
  case CoreFuncId::OpBitwiseNotNumber:
  case CoreFuncId::OpLeftShiftNumber:
  case CoreFuncId::OpRightShiftNumber:
  case CoreFuncId::OpEqualToBoolean:
  case CoreFuncId::OpNotEqualToBoolean:
  case CoreFuncId::OpEqualToNumber:
  case CoreFuncId::OpNotEqualToNumber:
  case CoreFuncId::OpLessThanNumber:
  case CoreFuncId::OpLessThanOrEqualToNumber:
  case CoreFuncId::OpGreaterThanNumber:
  case CoreFuncId::OpGreaterThanOrEqualToNumber:
  case CoreFuncId::OpAddString:
  case CoreFuncId::OpEqualToString:
  case CoreFuncId::OpNotEqualToString:
  case CoreFuncId::OpEqualToNil:
  case CoreFuncId::OpNotEqualToNil:
  case CoreFuncId::OpNotNil:
  case CoreFuncId::OpEqualToNumberNil:
  case CoreFuncId::OpEqualToNilNumber:
  case CoreFuncId::OpNotEqualToNumberNil:
  case CoreFuncId::OpNotEqualToNilNumber:
  case CoreFuncId::OpEqualToBooleanNil:
  case CoreFuncId::OpEqualToNilBoolean:
  case CoreFuncId::OpNotEqualToBooleanNil:
  case CoreFuncId::OpNotEqualToNilBoolean:
  case CoreFuncId::OpEqualToStringNil:
  case CoreFuncId::OpEqualToNilString:
  case CoreFuncId::OpNotEqualToStringNil:
  case CoreFuncId::OpNotEqualToNilString:
  case CoreFuncId::ConvNumberToString:
  case CoreFuncId::ConvStringToNumber:
  case CoreFuncId::ConvNumberToBoolean:
  case CoreFuncId::ConvBooleanToNumber:
  case CoreFuncId::ConvStringToBoolean:
  case CoreFuncId::ConvBooleanToString:
  case CoreFuncId::ListGet:
  case CoreFuncId::StringGet:
  case CoreFuncId::MapKeys:
  case CoreFuncId::MapValues:
  case CoreFuncId::MapSize:
  case CoreFuncId::MapClear:
  case CoreFuncId::MathAbs:
  case CoreFuncId::MathAcos:
  case CoreFuncId::MathAsin:
  case CoreFuncId::MathAtan:
  case CoreFuncId::MathAtan2:
  case CoreFuncId::MathCeil:
  case CoreFuncId::MathCos:
  case CoreFuncId::MathExp:
  case CoreFuncId::MathFloor:
  case CoreFuncId::MathLog:
  case CoreFuncId::MathMax:
  case CoreFuncId::MathMin:
  case CoreFuncId::MathPow:
  case CoreFuncId::MathRandom:
  case CoreFuncId::MathRound:
  case CoreFuncId::MathSin:
  case CoreFuncId::MathSqrt:
  case CoreFuncId::MathTan:
  case CoreFuncId::StrLength:
  case CoreFuncId::StrCharAt:
  case CoreFuncId::StrCharCodeAt:
  case CoreFuncId::StrIndexOf:
  case CoreFuncId::StrLastIndexOf:
  case CoreFuncId::StrSlice:
  case CoreFuncId::StrSubstring:
  case CoreFuncId::StrToLowerCase:
  case CoreFuncId::StrToUpperCase:
  case CoreFuncId::StrTrim:
  case CoreFuncId::StrSplit:
  case CoreFuncId::StrConcat:
  case CoreFuncId::BufferFrom:
  case CoreFuncId::BufferFromHex:
  case CoreFuncId::BufferFromString:
  case CoreFuncId::BufferLength:
  case CoreFuncId::BufferGet:
  case CoreFuncId::OpEqualToEnum:
  case CoreFuncId::OpNotEqualToEnum:
  case CoreFuncId::ConvEnumToString:
  case CoreFuncId::ConvEnumToNumber:
  case CoreFuncId::ConvEnumToValue:
    return CoreFuncDispatch::HostCall;
  case CoreFuncId::BrainContextGetVariable:
  case CoreFuncId::BrainContextSetVariable:
  case CoreFuncId::RuleContextGetVariable:
  case CoreFuncId::RuleContextSetVariable:
    return CoreFuncDispatch::ContextVariable;
  case CoreFuncId::ContextGetWhenResult:
  case CoreFuncId::ContextSetWhenResult:
    return CoreFuncDispatch::ContextWhenResult;
  case CoreFuncId::SensorRandom:
  case CoreFuncId::SensorOnPageEntered:
  case CoreFuncId::SensorTimeout:
  case CoreFuncId::SensorCurrentPage:
  case CoreFuncId::SensorPreviousPage:
  case CoreFuncId::SensorOtherwise:
  case CoreFuncId::SensorRuleTrigger:
  case CoreFuncId::ActuatorSwitchPage:
  case CoreFuncId::ActuatorRestartPage:
  case CoreFuncId::ActuatorYield:
  case CoreFuncId::ShaperOnce:
  case CoreFuncId::ShaperThreshold:
  case CoreFuncId::ShaperCount:
  case CoreFuncId::ShaperInvert:
  case CoreFuncId::ShaperLatch:
  case CoreFuncId::ShaperToggle:
  case CoreFuncId::ShaperNth:
  case CoreFuncId::ShaperSustained:
  case CoreFuncId::ShaperLinger:
  case CoreFuncId::ShaperCooldown:
  case CoreFuncId::ShaperMapped:
  case CoreFuncId::ShaperChanged:
  case CoreFuncId::ShaperSmoothed:
  case CoreFuncId::ShaperRamp:
    return CoreFuncDispatch::HostAction;
  }
  return CoreFuncDispatch::Unsupported;
}

} // namespace

TEST_CASE(
    "every core host function is realized by a dispatch surface (carve-out allow-list empty)") {
  // Surface (a) of the carve-out gate: no contract CoreFuncId falls to
  // HOST_CALL's default -> unsupported() path. The set of unsupported lowering
  // targets must equal the empty allow-list.
  for (uint32_t i = 0; i < wendoo::kCoreFuncIdCount; i++) {
    CAPTURE(i);
    CHECK(coreFuncDispatch(static_cast<CoreFuncId>(i)) != CoreFuncDispatch::Unsupported);
  }
}

TEST_CASE("every dispatchable core host-action id has a registered binding") {
  // Surface (b) of the carve-out gate: every core host-action id a program can
  // dispatch through HOST_ACTION_CALL has a binding with a body in the firmware
  // action table. A binding "exists" means a body is present, not merely an id
  // declared.
  CoreHostActionEnv env;
  const std::array<HostActionBinding, wendoo::kCoreHostActionBindingCount> bindings =
      wendoo::makeCoreHostActionBindings(env);
  const wendoo::Span<const HostActionBinding> table(bindings.data(), bindings.size());

  for (const wendoo::HostActionIds& action : wendoo::kCoreHostActions) {
    CAPTURE(action.actionId);
    const HostActionBinding* binding = findHostActionById(table, action.actionId);
    REQUIRE(binding != nullptr);
    CHECK((binding->execSync != nullptr || binding->execAsync != nullptr));
    // Each core action's fnId is a core function realized through the host-action
    // surface, tying the two carve-out surfaces together.
    CHECK(coreFuncDispatch(static_cast<CoreFuncId>(action.fnId)) == CoreFuncDispatch::HostAction);
  }
}

namespace {

// The reserved opcode numbers carry no VM handler and so never appear in a
// compiled program.
bool isReservedOp(Op op) {
  return op == Op::RESERVED_111 || op == Op::RESERVED_112 || op == Op::RESERVED_114;
}

std::vector<uint8_t> readFileBytes(const std::string& path) {
  std::ifstream stream(path, std::ios::binary);
  REQUIRE_MESSAGE(stream.good(), "cannot open ", path);
  return std::vector<uint8_t>(std::istreambuf_iterator<char>(stream),
                              std::istreambuf_iterator<char>());
}

std::string readTextFile(const std::string& path) {
  std::ifstream stream(path, std::ios::binary);
  REQUIRE_MESSAGE(stream.good(), "cannot open ", path);
  return std::string(std::istreambuf_iterator<char>(stream), std::istreambuf_iterator<char>());
}

} // namespace

TEST_CASE("opcode coverage derived from the shared conformance corpus binaries") {
  // Every f32 binary the shared corpus manifest indexes is decoded with the real
  // program reader and the union of the opcodes it carries is checked against
  // core's own operand schema. An opcode outside the schema fails; an opcode the
  // schema declares that no case reaches is listed in the test output, matching
  // the reporting the TypeScript side does.
  bool seen[256] = {};
  std::vector<uint8_t> arenaStorage(256 * 1024);

  const wendoo::test::JsonValue manifest = wendoo::test::parseJson(
      readTextFile(std::string(wendoo::test::kConformanceCorpusDir) + "/manifest.json"));
  uint32_t programs = 0;
  for (const wendoo::test::JsonValue& entry : manifest.member("cases").elements()) {
    const std::string id = entry.member("id").string();
    for (const wendoo::test::JsonValue& precision : entry.member("precisions").elements()) {
      if (precision.string() != "f32") {
        // This f32 build rejects an f64 variant's numeric entries; its opcodes
        // are those of its f32 sibling.
        continue;
      }
      CAPTURE(id);
      const std::string name = id + "." + precision.string() + ".program.bin";
      const std::vector<uint8_t> wire =
          readFileBytes(std::string(wendoo::test::kConformanceCorpusDir) + "/" + name);
      RegionArena arena(Span<uint8_t>(arenaStorage.data(), arenaStorage.size()));
      const Result<ProgramImage, LoadError> decoded = readProgramImage(
          ByteSpan(wire.data(), wire.size()), arena, wendoo::test::kConformanceReaderOptions);
      REQUIRE(decoded.isOk());
      for (size_t i = 0; i < decoded.value().instructions.size(); i++) {
        seen[static_cast<uint8_t>(decoded.value().instructions[i].op)] = true;
      }
      programs++;
    }
  }
  REQUIRE(programs > 0);

  // Every compiled rule carries the WHEN/DO boundary opcodes and a return, so a
  // corpus that does not reach them decoded nothing meaningful.
  for (const Op op : {Op::WHEN_START, Op::WHEN_END, Op::DO_START, Op::DO_END, Op::RET}) {
    CAPTURE(static_cast<int>(op));
    CHECK(seen[static_cast<uint8_t>(op)]);
  }

  uint32_t covered = 0;
  uint32_t declared = 0;
  std::vector<const OpOperandSchema*> uncovered;
  for (const OpOperandSchema& row : kOperandSchema) {
    declared++;
    if (seen[static_cast<uint8_t>(row.op)]) {
      covered++;
      continue;
    }
    if (isReservedOp(row.op)) {
      continue;
    }
    uncovered.push_back(&row);
  }
  MESSAGE("opcodes covered: " << covered << " of " << declared
                              << " (reserved slots included); with no covering case: "
                              << uncovered.size());
  for (const OpOperandSchema* row : uncovered) {
    MESSAGE("  opcode " << static_cast<int>(row->op));
  }
}
