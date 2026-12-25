#pragma once

#include <cstdint>

#include "core/runtime/managed-heap.h"
#include "core/runtime/pool.h"
#include "core/runtime/region-arena.h"
#include "core/runtime/value.h"

namespace wendoo {

/** The persistent state of one call site that has no row in the dense call-site tables. */
struct CallSiteRecord {
  /** The call site this record belongs to. */
  uint32_t callSiteId;
  /** Host state of the call site; meaningful only when {@link hostStatePresent}. */
  Value hostState;
  /**
   * Bytecode callsite-var slots, one per column of the program's stride, or
   * nullptr until the call site first stores one.
   */
  Value* slots;
  /** Whether the call site holds host state. */
  bool hostStatePresent;
  /** Whether the call site's one-time initializer gate is spent. */
  bool allocated;
};

/**
 * Pool-backed store of {@link CallSiteRecord}s keyed by exact call-site id. A
 * record exists only for a call site whose state was written; its storage comes
 * from the shared region on demand and is recycled on release.
 */
class CallSiteRecords {
public:
  /** An empty store drawing records and slot blocks from `arena`, which must outlive it. */
  explicit CallSiteRecords(RegionArena& arena) : records_(arena), slotBlocks_(arena) {}

  /** Releases every record and sets the callsite-var slot count of later ones to `slotStride`. */
  void reset(uint32_t slotStride);

  /** The record of `callSiteId`, or nullptr when it has none. */
  CallSiteRecord* find(uint32_t callSiteId);

  /**
   * The record of `callSiteId`, created empty when it has none. Returns nullptr
   * when the region cannot back a new record.
   */
  CallSiteRecord* findOrCreate(uint32_t callSiteId);

  /**
   * Stores `value` in callsite-var slot `idx` of `record`, which must be below
   * the slot stride. Returns false, storing nothing, when the region cannot back
   * the record's slots.
   */
  bool setSlot(CallSiteRecord& record, uint32_t idx, const Value& value);

  /** Returns `record` and its slots to the store for reuse. */
  void release(CallSiteRecord& record);

  /** Marks every value the records hold into `marker`. */
  void enumerateValues(GcMarker& marker);

private:
  size_t slotBlockBytes() const { return static_cast<size_t>(slotStride_) * sizeof(Value); }

  Pool<CallSiteRecord> records_;
  SlabAllocator slotBlocks_;
  uint32_t slotStride_ = 0;
};

} // namespace wendoo
