#include "core/runtime/call-site-records.h"

namespace wendoo {

void CallSiteRecords::reset(uint32_t slotStride) {
  records_.forEachLive([this](CallSiteRecord& record) { release(record); });
  slotStride_ = slotStride;
}

CallSiteRecord* CallSiteRecords::find(uint32_t callSiteId) {
  CallSiteRecord* found = nullptr;
  records_.forEachLive([&](CallSiteRecord& record) {
    if (record.callSiteId == callSiteId) {
      found = &record;
    }
  });
  return found;
}

CallSiteRecord* CallSiteRecords::findOrCreate(uint32_t callSiteId) {
  CallSiteRecord* record = find(callSiteId);
  if (record != nullptr) {
    return record;
  }
  record = records_.alloc();
  if (record != nullptr) {
    *record = CallSiteRecord{callSiteId, kNilValue, nullptr, false, false};
  }
  return record;
}

bool CallSiteRecords::setSlot(CallSiteRecord& record, uint32_t idx, const Value& value) {
  if (record.slots == nullptr) {
    record.slots = static_cast<Value*>(slotBlocks_.allocate(slotBlockBytes()));
    if (record.slots == nullptr) {
      return false;
    }
    for (uint32_t i = 0; i < slotStride_; i++) {
      record.slots[i] = kNilValue;
    }
  }
  record.slots[idx] = value;
  return true;
}

void CallSiteRecords::release(CallSiteRecord& record) {
  if (record.slots != nullptr) {
    slotBlocks_.release(record.slots, slotBlockBytes());
  }
  records_.free(&record);
}

void CallSiteRecords::enumerateValues(GcMarker& marker) {
  records_.forEachLive([&](CallSiteRecord& record) {
    if (record.hostStatePresent) {
      marker.mark(record.hostState);
    }
    for (uint32_t i = 0; record.slots != nullptr && i < slotStride_; i++) {
      marker.mark(record.slots[i]);
    }
  });
}

} // namespace wendoo
