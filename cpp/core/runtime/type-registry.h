#pragma once

#include <cstdint>
#include <cstring>

#include "core/platform/span.h"
#include "core/runtime/program.h"
#include "core/runtime/value.h"

namespace wendoo {

struct ExecutionContext;

/**
 * Reads a native struct field by id, returning the field value. `ctx` is the
 * brain execution context the read runs on.
 */
using NativeStructFieldGetter = Value (*)(const ExecutionContext& ctx, const Value& source,
                                          uint32_t fieldId);

/**
 * Writes a native struct field by id. Returns false to reject the write (e.g. a
 * read-only field).
 */
using NativeStructFieldSetter = bool (*)(const Value& source, uint32_t fieldId, const Value& value);

/**
 * Materializes a native struct value's handle during deep copy (assignment):
 * resolves a lazy handle (e.g. a resolver token) to the concrete value the
 * copy stores. Mirrors `snapshotNative` in
 * external/wendoo-lang/packages/core/src/runtime/type-defs.ts.
 */
using NativeStructSnapshot = Value (*)(const Value& source);

/**
 * Reports whether the host object behind a native struct value still exists.
 * Every truthiness test of a value of the type calls it, and a value it reports
 * gone is falsy. It must not change host state, and its answer may differ
 * between calls. Mirrors `exists` in
 * external/wendoo-lang/packages/core/src/runtime/type-defs.ts.
 */
using NativeStructExists = bool (*)(const Value& source);

/**
 * One struct type's hooks, keyed by the typeId a value of that type carries. The
 * `getter` maps a source value and field id to the field value; the `setter`
 * writes a field and reports accept/reject; the `exists` hook reports whether
 * the value's host object still exists. The field hooks serve managed and
 * native-backed values alike.
 */
struct NativeStructTypeBinding {
  /** TypeId a struct value of this type carries (its `Value::typeId`). */
  uint32_t typeId;

  /** Field reader. Must be non-null. */
  NativeStructFieldGetter getter;

  /** Field writer, or null when the type rejects all field writes. */
  NativeStructFieldSetter setter;

  /** Deep-copy handle snapshot, or null when the handle copies by reference. */
  NativeStructSnapshot snapshot = nullptr;

  /** Existence hook, or null when every value of the type is truthy. */
  NativeStructExists exists = nullptr;
};

/**
 * Field storage slot count of a host-registered (atom) struct type, keyed by its
 * stable type-atom id. `STRUCT_NEW` reads it to size a managed struct allocation
 * of that type, and its presence marks the type's values as managed heap structs.
 */
struct RegisteredStructSlotCount {
  /** Stable type-atom id of the registered struct type. */
  uint32_t atomId;

  /** Field storage slot count (its highest field id + 1). */
  uint32_t slotCount;
};

/** One field of a host-registered struct type: its name and its numeric field id. */
struct RegisteredStructField {
  /** NUL-terminated field name. */
  const char* name;

  /** The field's durable id, which is also its storage slot. */
  uint32_t fieldId;
};

/**
 * Fields of a host-registered (atom) struct type, keyed by its stable type-atom
 * id. A program's type table carries no field names for such a type, so
 * `GET_FIELD` and `SET_FIELD` resolve them here. A table may hold more than one
 * row for a type; its fields are those of all its rows.
 */
struct RegisteredStructFields {
  /** Stable type-atom id of the registered struct type. */
  uint32_t atomId;

  /** The row's fields. Empty for a type that declares none. */
  Span<const RegisteredStructField> fields;
};

/** Sentinel string-table index: the name is not a program string. */
inline constexpr uint32_t kNoStringIdx = 0xffffffffu;

/** One field of a struct type as {@link TypeRegistry::structFieldAt} yields it. */
struct StructFieldInfo {
  /** The field name's bytes, not NUL-terminated. */
  const char* name;

  /** Byte length of {@link name}. */
  uint32_t nameLength;

  /** The name's program string-table index, or {@link kNoStringIdx} for a host-registered type. */
  uint32_t nameStringIdx;

  /** The field's durable id, which is also its storage slot. */
  uint32_t fieldId;
};

/**
 * Resolves type identities against the decoded program image: struct field
 * names and slot counts, the instantiated container types the core builtins
 * produce, and the optional native field getter/setter and existence
 * hook of a struct type. Mirrors the role of `runtime.types` in
 * external/wendoo-lang/packages/core/src/runtime/vm.ts on the device.
 *
 * A struct type with no getter or setter keeps its fields in managed slab slots
 * indexed by field id.
 */
class TypeRegistry {
public:
  explicit TypeRegistry(const ProgramImage& program,
                        Span<const NativeStructTypeBinding> nativeStructs = {})
      : program_(&program), nativeStructs_(nativeStructs) {}

  /**
   * Installs the slot counts of host-registered (atom) struct types, read by
   * {@link registeredStructSlotCount}. `bindings` must outlive the registry.
   */
  void setRegisteredStructSlotCounts(Span<const RegisteredStructSlotCount> bindings) {
    registeredStructs_ = bindings;
  }

  /**
   * Resolves the field storage slot count of the registered (atom) struct type
   * `atomId`. Writes it to `slotCount` and returns true on a match; returns false
   * when no registered struct carries that atom id.
   */
  bool registeredStructSlotCount(uint32_t atomId, uint32_t& slotCount) const {
    for (size_t i = 0; i < registeredStructs_.size(); i++) {
      if (registeredStructs_[i].atomId == atomId) {
        slotCount = registeredStructs_[i].slotCount;
        return true;
      }
    }
    return false;
  }

  /**
   * Installs the fields of host-registered (atom) struct types, read by
   * {@link findStructField}. `rows` must outlive the registry.
   */
  void setRegisteredStructFields(Span<const RegisteredStructFields> rows) {
    registeredFields_ = rows;
  }

  /** The decoded program image this registry resolves against. */
  const ProgramImage& program() const { return *program_; }

  /**
   * Installs the native struct field accessors read by {@link
   * nativeStructGetter} and {@link nativeStructSetter}. `bindings` must outlive
   * the registry.
   */
  void setNativeStructBindings(Span<const NativeStructTypeBinding> bindings) {
    nativeStructs_ = bindings;
  }

  /** Field storage slot count of struct `typeIdx`, or 0 when it is not a struct. */
  uint32_t structSlotCount(uint32_t typeIdx) const {
    if (typeIdx >= program_->types.size()) {
      return 0;
    }
    const TypeEntry& entry = program_->types[typeIdx];
    return entry.tag == TypeTag::Struct ? entry.structOf.slotCount : 0;
  }

  /**
   * Resolves field name `name` (`length` bytes) to its field id on the type of a
   * struct value carrying `typeId`: a type-table index, or, when the table has
   * no such entry, the type-atom id a host-built value carries. Writes the id to
   * `fieldId` and returns true on a match; returns false when `typeId` is not a
   * struct type or its type has no such field.
   */
  bool findStructField(uint32_t typeId, const char* name, uint32_t length,
                       uint32_t& fieldId) const {
    if (typeId >= program_->types.size()) {
      return findRegisteredStructField(typeId, name, length, fieldId);
    }
    const TypeEntry& entry = program_->types[typeId];
    if (entry.tag == TypeTag::Atom) {
      return findRegisteredStructField(entry.atom.atomId, name, length, fieldId);
    }
    if (entry.tag != TypeTag::Struct) {
      return false;
    }
    for (uint32_t i = 0; i < entry.structOf.fieldsCount; i++) {
      const StructFieldRef& field = program_->structFields[entry.structOf.fieldsOffset + i];
      const StringRef& ref = program_->strings[field.nameStringIdx];
      if (ref.length == length &&
          (length == 0 ||
           std::memcmp(program_->stringData.data() + ref.offset, name, length) == 0)) {
        fieldId = field.fieldId;
        return true;
      }
    }
    return false;
  }

  /**
   * Reads the field at position `index` of the type of a struct value carrying
   * `typeId`, in the order the type lists its fields, into `out`. `typeId` is as
   * for {@link findStructField}. Returns false when the type has no field at
   * that position.
   */
  bool structFieldAt(uint32_t typeId, uint32_t index, StructFieldInfo& out) const {
    uint32_t atomId = typeId;
    if (typeId < program_->types.size()) {
      const TypeEntry& entry = program_->types[typeId];
      if (entry.tag == TypeTag::Struct) {
        if (index >= entry.structOf.fieldsCount) {
          return false;
        }
        const StructFieldRef& field = program_->structFields[entry.structOf.fieldsOffset + index];
        const StringRef& ref = program_->strings[field.nameStringIdx];
        out = {reinterpret_cast<const char*>(program_->stringData.data()) + ref.offset, ref.length,
               field.nameStringIdx, field.fieldId};
        return true;
      }
      if (entry.tag != TypeTag::Atom) {
        return false;
      }
      atomId = entry.atom.atomId;
    }
    for (const RegisteredStructFields& row : registeredFields_) {
      if (row.atomId != atomId) {
        continue;
      }
      if (index < row.fields.size()) {
        const RegisteredStructField& field = row.fields[index];
        out = {field.name, static_cast<uint32_t>(std::strlen(field.name)), kNoStringIdx,
               field.fieldId};
        return true;
      }
      index -= static_cast<uint32_t>(row.fields.size());
    }
    return false;
  }

  /** Type-table index of `List<elemTypeIdx>`, or {@link kNoTypeIdx} when the program has none. */
  uint32_t findListType(uint32_t elemTypeIdx) const {
    for (uint32_t i = 0; i < program_->types.size(); i++) {
      const TypeEntry& entry = program_->types[i];
      if (entry.tag == TypeTag::List && entry.list.elem == elemTypeIdx) {
        return i;
      }
    }
    return kNoTypeIdx;
  }

  /** Type-table index of `Map<keyTypeIdx,valueTypeIdx>`, or {@link kNoTypeIdx} when absent. */
  uint32_t findMapType(uint32_t keyTypeIdx, uint32_t valueTypeIdx) const {
    for (uint32_t i = 0; i < program_->types.size(); i++) {
      const TypeEntry& entry = program_->types[i];
      if (entry.tag == TypeTag::Map && entry.map.key == keyTypeIdx &&
          entry.map.value == valueTypeIdx) {
        return i;
      }
    }
    return kNoTypeIdx;
  }

  /** Type-table index of the core/target atom type `atomId`, or {@link kNoTypeIdx} when absent. */
  uint32_t findAtomType(uint32_t atomId) const {
    for (uint32_t i = 0; i < program_->types.size(); i++) {
      const TypeEntry& entry = program_->types[i];
      if (entry.tag == TypeTag::Atom && entry.atom.atomId == atomId) {
        return i;
      }
    }
    return kNoTypeIdx;
  }

  /**
   * Whether a struct value carrying `typeId` is a managed heap struct: a
   * program struct type, a registered atom struct type with storage slots, or
   * no type at all ({@link kNoTypeIdx}). A host-built struct whose type the
   * program's table lacks carries the type's atom id. Native struct values (an
   * injected execution context, a device receiver) carry type ids outside this
   * set and hold no heap handle.
   */
  bool isManagedStructType(uint32_t typeId) const {
    if (typeId == kNoTypeIdx) {
      return true;
    }
    uint32_t slotCount = 0;
    if (typeId >= program_->types.size()) {
      return registeredStructSlotCount(typeId, slotCount);
    }
    const TypeEntry& entry = program_->types[typeId];
    if (entry.tag == TypeTag::Struct) {
      return true;
    }
    return entry.tag == TypeTag::Atom && registeredStructSlotCount(entry.atom.atomId, slotCount);
  }

  /** The field getter for a struct value carrying `typeId`, or null when its type registers none.
   */
  NativeStructFieldGetter nativeStructGetter(uint32_t typeId) const {
    const NativeStructTypeBinding* binding = findNativeStruct(typeId);
    return binding != nullptr ? binding->getter : nullptr;
  }

  /** The field setter for a struct value carrying `typeId`, or null when its type registers none.
   */
  NativeStructFieldSetter nativeStructSetter(uint32_t typeId) const {
    const NativeStructTypeBinding* binding = findNativeStruct(typeId);
    return binding != nullptr ? binding->setter : nullptr;
  }

  /** The deep-copy handle snapshot for a struct value carrying `typeId`, or null when the handle
   * copies by reference. */
  NativeStructSnapshot nativeStructSnapshot(uint32_t typeId) const {
    const NativeStructTypeBinding* binding = findNativeStruct(typeId);
    return binding != nullptr ? binding->snapshot : nullptr;
  }

  /** The existence hook for a struct value carrying `typeId`, or null when every value of its type
   * is truthy. */
  NativeStructExists nativeStructExists(uint32_t typeId) const {
    const NativeStructTypeBinding* binding = findNativeStruct(typeId);
    return binding != nullptr ? binding->exists : nullptr;
  }

private:
  const NativeStructTypeBinding* findNativeStruct(uint32_t typeId) const {
    // A binding keyed kNoTypeIdx is for a type the program lacks; it serves no value.
    if (typeId == kNoTypeIdx) {
      return nullptr;
    }
    for (size_t i = 0; i < nativeStructs_.size(); i++) {
      if (nativeStructs_[i].typeId == typeId) {
        return &nativeStructs_[i];
      }
    }
    return nullptr;
  }

  bool findRegisteredStructField(uint32_t atomId, const char* name, uint32_t length,
                                 uint32_t& fieldId) const {
    for (const RegisteredStructFields& row : registeredFields_) {
      if (row.atomId != atomId) {
        continue;
      }
      for (const RegisteredStructField& field : row.fields) {
        if (std::strlen(field.name) == length && std::memcmp(field.name, name, length) == 0) {
          fieldId = field.fieldId;
          return true;
        }
      }
    }
    return false;
  }

  const ProgramImage* program_;
  Span<const NativeStructTypeBinding> nativeStructs_;
  Span<const RegisteredStructSlotCount> registeredStructs_;
  Span<const RegisteredStructFields> registeredFields_;
};

} // namespace wendoo
