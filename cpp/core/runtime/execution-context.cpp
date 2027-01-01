#include "core/runtime/execution-context.h"

#include "core/runtime/rule-var-store.h"

namespace wendoo {

bool ExecutionContext::isRuleNew(uint32_t ruleFuncId) const {
  for (uint32_t cur = ruleFuncId; cur != kNoFuncId; cur = parentRuleFuncId(*this, cur)) {
    if (cur < ruleNewAtTick.size() && ruleNewAtTick[cur] == currentTick) {
      return true;
    }
  }
  return false;
}

Value ExecutionContext::callSiteSlot(uint32_t callSiteId, uint32_t idx) const {
  if (idx >= callSiteSlotStride) {
    return kNilValue;
  }
  if (hasDenseCallSite(callSiteId)) {
    return callSiteSlots[callSiteId * callSiteSlotStride + idx];
  }
  const CallSiteRecord* record = findCallSiteRecord(callSiteId);
  return record != nullptr && record->slots != nullptr ? record->slots[idx] : kNilValue;
}

bool ExecutionContext::setCallSiteSlot(uint32_t callSiteId, uint32_t idx, const Value& value) {
  if (hasDenseCallSite(callSiteId)) {
    callSiteSlots[callSiteId * callSiteSlotStride + idx] = value;
    return true;
  }
  CallSiteRecord* record = callSiteRecordForWrite(callSiteId);
  if (record == nullptr) {
    return false;
  }
  if (!callSiteRecords->setSlot(*record, idx, value)) {
    failCallSiteAccess(ErrorCode::StackOverflow);
    return false;
  }
  return true;
}

bool ExecutionContext::ensureCallSite(uint32_t callSiteId) {
  bool* allocated = nullptr;
  if (hasDenseCallSite(callSiteId)) {
    allocated = &callSiteAllocated[callSiteId];
  } else {
    CallSiteRecord* record = callSiteRecordForWrite(callSiteId);
    if (record == nullptr) {
      return false;
    }
    allocated = &record->allocated;
  }
  if (*allocated) {
    return false;
  }
  *allocated = true;
  return true;
}

void ExecutionContext::resetCallSite(uint32_t callSiteId) {
  if (!hasDenseCallSite(callSiteId)) {
    CallSiteRecord* record = findCallSiteRecord(callSiteId);
    if (record != nullptr) {
      callSiteRecords->release(*record);
    }
    return;
  }
  callSiteStates[callSiteId] = kNilValue;
  callSiteStatePresent[callSiteId] = false;
  for (uint32_t idx = 0; idx < callSiteSlotStride; idx++) {
    callSiteSlots[callSiteId * callSiteSlotStride + idx] = kNilValue;
  }
  callSiteAllocated[callSiteId] = false;
}

const Value& ExecutionContext::callSiteState() {
  const Value* state = currentCallSiteState();
  return state != nullptr ? *state : kNilValue;
}

bool ExecutionContext::setCallSiteState(const Value& value) {
  if (!requireCallSite()) {
    return false;
  }
  if (hasDenseCallSite(currentCallSiteId)) {
    callSiteStates[currentCallSiteId] = value;
    callSiteStatePresent[currentCallSiteId] = true;
    return true;
  }
  CallSiteRecord* record = callSiteRecordForWrite(currentCallSiteId);
  if (record == nullptr) {
    return false;
  }
  record->hostState = value;
  record->hostStatePresent = true;
  return true;
}

void ExecutionContext::clearCallSiteState() {
  if (!requireCallSite()) {
    return;
  }
  if (hasDenseCallSite(currentCallSiteId)) {
    callSiteStates[currentCallSiteId] = kNilValue;
    callSiteStatePresent[currentCallSiteId] = false;
    return;
  }
  CallSiteRecord* record = findCallSiteRecord(currentCallSiteId);
  if (record != nullptr) {
    record->hostState = kNilValue;
    record->hostStatePresent = false;
  }
}

bool ExecutionContext::takeCallSiteFault(ErrorCode& code) {
  if (!callSiteFaulted) {
    return false;
  }
  callSiteFaulted = false;
  code = callSiteFault;
  return true;
}

CallSiteRecord* ExecutionContext::findCallSiteRecord(uint32_t callSiteId) const {
  return callSiteRecords != nullptr ? callSiteRecords->find(callSiteId) : nullptr;
}

CallSiteRecord* ExecutionContext::callSiteRecordForWrite(uint32_t callSiteId) {
  if (callSiteRecords == nullptr) {
    failCallSiteAccess(ErrorCode::HostError);
    return nullptr;
  }
  CallSiteRecord* record = callSiteRecords->findOrCreate(callSiteId);
  if (record == nullptr) {
    failCallSiteAccess(ErrorCode::StackOverflow);
  }
  return record;
}

const Value* ExecutionContext::currentCallSiteState() {
  if (!requireCallSite()) {
    return nullptr;
  }
  if (hasDenseCallSite(currentCallSiteId)) {
    return callSiteStatePresent[currentCallSiteId] ? &callSiteStates[currentCallSiteId] : nullptr;
  }
  const CallSiteRecord* record = findCallSiteRecord(currentCallSiteId);
  return record != nullptr && record->hostStatePresent ? &record->hostState : nullptr;
}

bool ExecutionContext::requireCallSite() {
  if (currentCallSiteId == kNoCallSiteId) {
    failCallSiteAccess(ErrorCode::ScriptError);
    return false;
  }
  return true;
}

void ExecutionContext::failCallSiteAccess(ErrorCode code) {
  if (!callSiteFaulted) {
    callSiteFaulted = true;
    callSiteFault = code;
  }
}

} // namespace wendoo
