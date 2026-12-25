#include <cstdint>
#include <fstream>
#include <iterator>
#include <map>
#include <string>
#include <vector>

#include "core/runtime/core-func-id.h"
#include "core/runtime/core-host-actions.h"
#include "core/runtime/core-type-atom-id.h"
#include "doctest/doctest.h"
#include "fixture-paths.h"

using wendoo::CoreFuncId;
using wendoo::CoreTypeAtomId;

namespace {

/** Members of a C++ id mirror: name to number. */
using IdTable = std::map<std::string, uint32_t>;

/** One {@link IdTable} row, named by the enumerator itself. */
#define MC_ID(enumType, member) {#member, static_cast<uint32_t>(enumType::member)}

const IdTable kFuncIds = {
    MC_ID(CoreFuncId, OpAndBoolean),
    MC_ID(CoreFuncId, OpOrBoolean),
    MC_ID(CoreFuncId, OpNotBoolean),
    MC_ID(CoreFuncId, OpAddNumber),
    MC_ID(CoreFuncId, OpSubtractNumber),
    MC_ID(CoreFuncId, OpMultiplyNumber),
    MC_ID(CoreFuncId, OpDivideNumber),
    MC_ID(CoreFuncId, OpModuloNumber),
    MC_ID(CoreFuncId, OpPowerNumber),
    MC_ID(CoreFuncId, OpNegateNumber),
    MC_ID(CoreFuncId, OpBitwiseAndNumber),
    MC_ID(CoreFuncId, OpBitwiseOrNumber),
    MC_ID(CoreFuncId, OpBitwiseXorNumber),
    MC_ID(CoreFuncId, OpBitwiseNotNumber),
    MC_ID(CoreFuncId, OpLeftShiftNumber),
    MC_ID(CoreFuncId, OpRightShiftNumber),
    MC_ID(CoreFuncId, OpEqualToBoolean),
    MC_ID(CoreFuncId, OpNotEqualToBoolean),
    MC_ID(CoreFuncId, OpEqualToNumber),
    MC_ID(CoreFuncId, OpNotEqualToNumber),
    MC_ID(CoreFuncId, OpLessThanNumber),
    MC_ID(CoreFuncId, OpLessThanOrEqualToNumber),
    MC_ID(CoreFuncId, OpGreaterThanNumber),
    MC_ID(CoreFuncId, OpGreaterThanOrEqualToNumber),
    MC_ID(CoreFuncId, OpAddString),
    MC_ID(CoreFuncId, OpEqualToString),
    MC_ID(CoreFuncId, OpNotEqualToString),
    MC_ID(CoreFuncId, OpEqualToNil),
    MC_ID(CoreFuncId, OpNotEqualToNil),
    MC_ID(CoreFuncId, OpNotNil),
    MC_ID(CoreFuncId, OpEqualToNumberNil),
    MC_ID(CoreFuncId, OpEqualToNilNumber),
    MC_ID(CoreFuncId, OpNotEqualToNumberNil),
    MC_ID(CoreFuncId, OpNotEqualToNilNumber),
    MC_ID(CoreFuncId, OpEqualToBooleanNil),
    MC_ID(CoreFuncId, OpEqualToNilBoolean),
    MC_ID(CoreFuncId, OpNotEqualToBooleanNil),
    MC_ID(CoreFuncId, OpNotEqualToNilBoolean),
    MC_ID(CoreFuncId, OpEqualToStringNil),
    MC_ID(CoreFuncId, OpEqualToNilString),
    MC_ID(CoreFuncId, OpNotEqualToStringNil),
    MC_ID(CoreFuncId, OpNotEqualToNilString),
    MC_ID(CoreFuncId, ConvNumberToString),
    MC_ID(CoreFuncId, ConvStringToNumber),
    MC_ID(CoreFuncId, ConvNumberToBoolean),
    MC_ID(CoreFuncId, ConvBooleanToNumber),
    MC_ID(CoreFuncId, ConvStringToBoolean),
    MC_ID(CoreFuncId, ConvBooleanToString),
    MC_ID(CoreFuncId, BrainContextGetVariable),
    MC_ID(CoreFuncId, BrainContextSetVariable),
    MC_ID(CoreFuncId, RuleContextGetVariable),
    MC_ID(CoreFuncId, RuleContextSetVariable),
    MC_ID(CoreFuncId, SensorRandom),
    MC_ID(CoreFuncId, SensorOnPageEntered),
    MC_ID(CoreFuncId, SensorTimeout),
    MC_ID(CoreFuncId, SensorCurrentPage),
    MC_ID(CoreFuncId, SensorPreviousPage),
    MC_ID(CoreFuncId, ActuatorSwitchPage),
    MC_ID(CoreFuncId, ActuatorRestartPage),
    MC_ID(CoreFuncId, ActuatorYield),
    MC_ID(CoreFuncId, ListGet),
    MC_ID(CoreFuncId, StringGet),
    MC_ID(CoreFuncId, MapKeys),
    MC_ID(CoreFuncId, MapValues),
    MC_ID(CoreFuncId, MapSize),
    MC_ID(CoreFuncId, MapClear),
    MC_ID(CoreFuncId, MathAbs),
    MC_ID(CoreFuncId, MathAcos),
    MC_ID(CoreFuncId, MathAsin),
    MC_ID(CoreFuncId, MathAtan),
    MC_ID(CoreFuncId, MathAtan2),
    MC_ID(CoreFuncId, MathCeil),
    MC_ID(CoreFuncId, MathCos),
    MC_ID(CoreFuncId, MathExp),
    MC_ID(CoreFuncId, MathFloor),
    MC_ID(CoreFuncId, MathLog),
    MC_ID(CoreFuncId, MathMax),
    MC_ID(CoreFuncId, MathMin),
    MC_ID(CoreFuncId, MathPow),
    MC_ID(CoreFuncId, MathRandom),
    MC_ID(CoreFuncId, MathRound),
    MC_ID(CoreFuncId, MathSin),
    MC_ID(CoreFuncId, MathSqrt),
    MC_ID(CoreFuncId, MathTan),
    MC_ID(CoreFuncId, StrLength),
    MC_ID(CoreFuncId, StrCharAt),
    MC_ID(CoreFuncId, StrCharCodeAt),
    MC_ID(CoreFuncId, StrIndexOf),
    MC_ID(CoreFuncId, StrLastIndexOf),
    MC_ID(CoreFuncId, StrSlice),
    MC_ID(CoreFuncId, StrSubstring),
    MC_ID(CoreFuncId, StrToLowerCase),
    MC_ID(CoreFuncId, StrToUpperCase),
    MC_ID(CoreFuncId, StrTrim),
    MC_ID(CoreFuncId, StrSplit),
    MC_ID(CoreFuncId, StrConcat),
    MC_ID(CoreFuncId, BufferFrom),
    MC_ID(CoreFuncId, BufferFromHex),
    MC_ID(CoreFuncId, BufferFromString),
    MC_ID(CoreFuncId, BufferLength),
    MC_ID(CoreFuncId, BufferGet),
    MC_ID(CoreFuncId, ContextGetWhenResult),
    MC_ID(CoreFuncId, OpEqualToEnum),
    MC_ID(CoreFuncId, OpNotEqualToEnum),
    MC_ID(CoreFuncId, ConvEnumToString),
    MC_ID(CoreFuncId, ConvEnumToNumber),
    MC_ID(CoreFuncId, SensorOtherwise),
    MC_ID(CoreFuncId, SensorRuleTrigger),
    MC_ID(CoreFuncId, ShaperOnce),
    MC_ID(CoreFuncId, ContextSetWhenResult),
    MC_ID(CoreFuncId, ShaperThreshold),
    MC_ID(CoreFuncId, ShaperCount),
    MC_ID(CoreFuncId, ShaperInvert),
    MC_ID(CoreFuncId, ShaperLatch),
    MC_ID(CoreFuncId, ShaperToggle),
    MC_ID(CoreFuncId, ShaperNth),
    MC_ID(CoreFuncId, ShaperSustained),
    MC_ID(CoreFuncId, ShaperLinger),
    MC_ID(CoreFuncId, ShaperCooldown),
    MC_ID(CoreFuncId, ShaperMapped),
    MC_ID(CoreFuncId, ShaperChanged),
    MC_ID(CoreFuncId, ShaperSmoothed),
    MC_ID(CoreFuncId, ShaperRamp),
    MC_ID(CoreFuncId, ConvEnumToValue),
};

const IdTable kTypeAtomIds = {
    MC_ID(CoreTypeAtomId, Void),         MC_ID(CoreTypeAtomId, Nil),
    MC_ID(CoreTypeAtomId, Boolean),      MC_ID(CoreTypeAtomId, Number),
    MC_ID(CoreTypeAtomId, String),       MC_ID(CoreTypeAtomId, Any),
    MC_ID(CoreTypeAtomId, Function),     MC_ID(CoreTypeAtomId, AnyList),
    MC_ID(CoreTypeAtomId, BrainContext), MC_ID(CoreTypeAtomId, EngineContext),
    MC_ID(CoreTypeAtomId, RuleContext),  MC_ID(CoreTypeAtomId, Context),
    MC_ID(CoreTypeAtomId, Buffer),
};

#undef MC_ID

/** One {@link IdTable} row of a core host action: its record's name and action id. */
#define MC_ACTION_ID(member) {#member, wendoo::CoreHostActions::member.actionId}

const IdTable kHostActionIds = {
    MC_ACTION_ID(SwitchPage),  MC_ACTION_ID(RestartPage),   MC_ACTION_ID(Yield),
    MC_ACTION_ID(Random),      MC_ACTION_ID(OnPageEntered), MC_ACTION_ID(Timeout),
    MC_ACTION_ID(CurrentPage), MC_ACTION_ID(PreviousPage),  MC_ACTION_ID(Otherwise),
    MC_ACTION_ID(RuleTrigger), MC_ACTION_ID(Once),          MC_ACTION_ID(Threshold),
    MC_ACTION_ID(Count),       MC_ACTION_ID(Invert),        MC_ACTION_ID(Latch),
    MC_ACTION_ID(Toggle),      MC_ACTION_ID(Nth),           MC_ACTION_ID(Sustained),
    MC_ACTION_ID(Linger),      MC_ACTION_ID(Cooldown),      MC_ACTION_ID(Mapped),
    MC_ACTION_ID(Changed),     MC_ACTION_ID(Smoothed),      MC_ACTION_ID(Ramp),
};

#undef MC_ACTION_ID

// Decodes the committed id table emitted by
// packages/wodal/src/targets/microbit-v2/wendoo/core-id-vectors.spec.ts:
//   magic 'M' 'C' 'I' '1' | the CoreFuncId table | the CoreTypeAtomId table |
//   the CoreHostActions table (each record's name and action id)
//   table: varuint member count | per member: varuint id | varuint name byte
//   length | name bytes
struct Cursor {
  const std::vector<uint8_t>& buf;
  size_t pos = 0;

  uint8_t u8() {
    REQUIRE(pos < buf.size());
    return buf[pos++];
  }

  uint32_t varuint() {
    uint32_t value = 0;
    uint32_t shift = 0;
    while (true) {
      const uint8_t byte = u8();
      value |= static_cast<uint32_t>(byte & 0x7f) << shift;
      if ((byte & 0x80) == 0) {
        break;
      }
      shift += 7;
    }
    return value;
  }

  std::string text() {
    const uint32_t length = varuint();
    std::string value;
    for (uint32_t i = 0; i < length; i++) {
      value.push_back(static_cast<char>(u8()));
    }
    return value;
  }
};

std::vector<uint8_t> readFile(const std::string& path) {
  std::ifstream in(path, std::ios::binary);
  REQUIRE_MESSAGE(in.good(), "missing fixture: " << path);
  return std::vector<uint8_t>((std::istreambuf_iterator<char>(in)),
                              std::istreambuf_iterator<char>());
}

/** Reads one id table from `cursor`. */
IdTable readTable(Cursor& cursor) {
  IdTable table;
  const uint32_t count = cursor.varuint();
  for (uint32_t i = 0; i < count; i++) {
    const uint32_t id = cursor.varuint();
    table[cursor.text()] = id;
  }
  return table;
}

} // namespace

TEST_CASE("the core id mirrors equal the TypeScript declarations") {
  const std::vector<uint8_t> buf =
      readFile(std::string(wendoo::test::kWodalFixturesDir) + "/core-id-vectors.bin");
  Cursor cursor{buf};
  REQUIRE(cursor.u8() == 0x4d); // 'M'
  REQUIRE(cursor.u8() == 0x43); // 'C'
  REQUIRE(cursor.u8() == 0x49); // 'I'
  REQUIRE(cursor.u8() == 0x31); // '1'

  // Each mirror's declared count covers a member the tables above omit.
  CHECK(readTable(cursor) == kFuncIds);
  CHECK(kFuncIds.size() == wendoo::kCoreFuncIdCount);
  CHECK(readTable(cursor) == kTypeAtomIds);
  CHECK(kTypeAtomIds.size() == wendoo::kCoreTypeAtomIdCount);
  CHECK(readTable(cursor) == kHostActionIds);
  CHECK(kHostActionIds.size() == std::size(wendoo::kCoreHostActions));
  CHECK(cursor.pos == buf.size());
}
