#include <cstdint>
#include <fstream>
#include <iterator>
#include <string>
#include <vector>

#include "core/codec/program-reader.h"
#include "core/runtime/bytecode.h"
#include "doctest/doctest.h"
#include "fixture-paths.h"
#include "hostkit/observable-trace.h"
#include "hostkit/program-dump.h"
#include "json.h"

using wendoo::kOpCount;
using wendoo::kOperandSchema;
using wendoo::Op;
using wendoo::operandSchemaFor;
using wendoo::OpOperandSchema;

namespace {

// Decodes the committed format table emitted by
// packages/wodal/src/targets/microbit-v2/wendoo/program-format-vectors.spec.ts:
//   magic 'M' 'C' 'F' '1' | varuint binary program format version | varuint
//   canonical dump format version | varuint observable trace format version |
//   varuint opcode count | per opcode: u8 opcode, u8 operand count, per
//   operand: u8 encoding (0 unsigned, 1 signed), u8 optional (0 or 1)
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
};

std::vector<uint8_t> readFile(const std::string& path) {
  std::ifstream in(path, std::ios::binary);
  REQUIRE_MESSAGE(in.good(), "missing fixture: " << path);
  return std::vector<uint8_t>((std::istreambuf_iterator<char>(in)),
                              std::istreambuf_iterator<char>());
}

} // namespace

TEST_CASE("format versions and the operand schema equal the TypeScript reference") {
  const std::vector<uint8_t> buf =
      readFile(std::string(wendoo::test::kWodalFixturesDir) + "/program-format-vectors.bin");
  Cursor cursor{buf};

  REQUIRE(cursor.u8() == 0x4d); // 'M'
  REQUIRE(cursor.u8() == 0x43); // 'C'
  REQUIRE(cursor.u8() == 0x46); // 'F'
  REQUIRE(cursor.u8() == 0x31); // '1'

  CHECK(cursor.varuint() == wendoo::kBinaryProgramFormatVersion);
  CHECK(cursor.varuint() == wendoo::kCanonicalProgramDumpFormatVersion);
  CHECK(cursor.varuint() == wendoo::kObservableTraceFormatVersion);

  // Each opcode appears once in the table, so equal counts and a matching row
  // for every table entry make the two schemas equal.
  const uint32_t count = cursor.varuint();
  CHECK(count == kOpCount);
  CHECK(count == std::size(kOperandSchema));
  for (uint32_t i = 0; i < count; i++) {
    const uint8_t opcode = cursor.u8();
    CAPTURE(static_cast<int>(opcode));
    const uint32_t operandCount = cursor.u8();
    const OpOperandSchema* row = operandSchemaFor(static_cast<Op>(opcode));
    CHECK(row != nullptr);
    if (row != nullptr) {
      CHECK(row->operandCount == operandCount);
    }
    for (uint32_t j = 0; j < operandCount; j++) {
      CAPTURE(j);
      const uint8_t encoding = cursor.u8();
      const uint8_t optional = cursor.u8();
      if (row != nullptr && j < row->operandCount) {
        CHECK(static_cast<uint8_t>(row->operands[j].encoding) == encoding);
        CHECK(row->operands[j].optional == (optional != 0));
      }
    }
  }
  CHECK(cursor.pos == buf.size());
}

TEST_CASE("the shared corpus is minted at the trace format version this renderer writes") {
  const std::vector<uint8_t> manifest =
      readFile(std::string(wendoo::test::kConformanceCorpusDir) + "/manifest.json");
  const wendoo::test::JsonValue root =
      wendoo::test::parseJson(std::string(manifest.begin(), manifest.end()));
  CHECK(static_cast<uint32_t>(root.member("traceFormatVersion").number()) ==
        wendoo::kObservableTraceFormatVersion);
}
