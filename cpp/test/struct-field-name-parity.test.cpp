#include <cstdint>
#include <fstream>
#include <iterator>
#include <map>
#include <string>
#include <vector>

#include "core/runtime/type-registry.h"
#include "doctest/doctest.h"
#include "fixture-paths.h"
#include "targets/microbit-v2/abi/registered-struct-fields.h"

namespace {

/** Fields of one struct type: name to field id. */
using FieldTable = std::map<std::string, uint32_t>;

/** Fields of every struct type, by the type's atom id. */
using StructTable = std::map<uint32_t, FieldTable>;

// Decodes the committed field table emitted by
// packages/wodal/src/targets/microbit-v2/wendoo/struct-field-name-vectors.spec.ts:
//   magic 'M' 'S' 'F' '1' | varuint type count | per type: varuint atom id |
//   varuint field count | per field: varuint field id | varuint name byte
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

} // namespace

TEST_CASE("the registered struct field tables equal the TypeScript type registry") {
  const std::vector<uint8_t> buf =
      readFile(std::string(wendoo::test::kWodalFixturesDir) + "/struct-field-name-vectors.bin");
  Cursor cursor{buf};
  REQUIRE(cursor.u8() == 0x4d); // 'M'
  REQUIRE(cursor.u8() == 0x53); // 'S'
  REQUIRE(cursor.u8() == 0x46); // 'F'
  REQUIRE(cursor.u8() == 0x31); // '1'

  StructTable expected;
  const uint32_t typeCount = cursor.varuint();
  for (uint32_t i = 0; i < typeCount; i++) {
    FieldTable& fields = expected[cursor.varuint()];
    const uint32_t fieldCount = cursor.varuint();
    for (uint32_t j = 0; j < fieldCount; j++) {
      const uint32_t fieldId = cursor.varuint();
      fields[cursor.text()] = fieldId;
    }
  }
  REQUIRE(cursor.pos == buf.size());
  REQUIRE(expected.size() == typeCount);

  StructTable declared;
  for (const wendoo::RegisteredStructFields& row : wendoo::kMicroBitV2RegisteredStructFields) {
    FieldTable& fields = declared[row.atomId];
    for (const wendoo::RegisteredStructField& field : row.fields) {
      CAPTURE(field.name);
      CHECK(fields.emplace(field.name, field.fieldId).second);
    }
  }

  CHECK(declared.size() == expected.size());
  for (const StructTable::value_type& type : expected) {
    const uint32_t atomId = type.first;
    CAPTURE(atomId);
    REQUIRE(declared.count(atomId) == 1);
    CHECK(declared.at(atomId) == type.second);
  }
}
