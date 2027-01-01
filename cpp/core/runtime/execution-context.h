#pragma once

#include <cstddef>
#include <cstdint>

#include "core/platform/span.h"
#include "core/runtime/call-site-records.h"
#include "core/runtime/error-code.h"
#include "core/runtime/handle-table.h"
#include "core/runtime/mc-number.h"
#include "core/runtime/program.h"
#include "core/runtime/region-arena.h"
#include "core/runtime/value.h"

namespace wendoo {

/** Sentinel call-site id: no call site is bound. */
inline constexpr uint32_t kNoCallSiteId = 0xffffffffu;

/**
 * Outcome of a rule's most recent WHEN evaluation, recorded by the VM at the
 * WHEN boundary opcodes. Mirrors `RuleFiringState` in
 * external/wendoo-lang/packages/core/src/runtime/rule-services.ts.
 */
enum class RuleFiringState : uint8_t {
  /** The rule's most recent completed WHEN evaluation passed its gate. */
  DidFire = 0,
  /** The rule's most recent completed WHEN evaluation failed its gate. */
  DidNotFire = 1,
  /** The rule began its WHEN check and has not yet reached a gate. */
  Evaluating = 2,
};

/**
 * Whether the running fiber is the body of an asynchronous bytecode action, and
 * if so whether that body is new: its rule was new in the think that dispatched
 * it, and the body is in its first slice. Mirrors the optional
 * `currentActionBodyNew` of `ExecutionContext` in
 * external/wendoo-lang/packages/core/src/runtime/context.ts.
 */
enum class ActionBodyNewness : uint8_t {
  /** The fiber runs no asynchronous action body. */
  NoBody = 0,
  New = 1,
  NotNew = 2,
};

/**
 * Brain-wide runtime state one execution observes: the think-loop time
 * stamps, the bound call site, per-callsite state, and the brain variable
 * slots. Mirrors the runtime-state surface
 * of `ExecutionContext` in
 * external/wendoo-lang/packages/core/src/runtime/context.ts for the
 * implemented opcode subset.
 *
 * The slot tables are sized to the loaded program and drawn from the shared
 * region by {@link bindSlots} (the brain runtime binds them at startup); they
 * are empty until then. A slot access past a table's size is a host-contract
 * violation the VM faults `ErrorCode::HostError`.
 */
struct ExecutionContext {
  /** Current think time in milliseconds. Stamped before each tick. */
  mc_number_t time = 0;

  /**
   * Milliseconds since the previous think; 0 until a previous think exists.
   * Stamped before each tick.
   */
  mc_number_t dt = 0;

  /** Current tick number. Incremented on each think. */
  uint32_t currentTick = 0;

  /**
   * The call site being executed: a call's or a lifecycle hook's own site
   * during it, otherwise the site of the innermost action body the running
   * fiber runs, or {@link kNoCallSiteId} when it runs none.
   */
  uint32_t currentCallSiteId = kNoCallSiteId;

  /**
   * Rule funcId in scope for the running fiber's top frame, or
   * {@link kNoFuncId} when no rule is.
   */
  uint32_t currentRuleFuncId = kNoFuncId;

  /**
   * Newness of the action body the running fiber runs. The scheduler binds it at
   * the start of each fiber slice. Ask through {@link isCurrentRuleNew}.
   */
  ActionBodyNewness currentActionBody = ActionBodyNewness::NoBody;

  /**
   * One more than the largest call-site operand of any call instruction in the
   * program, 0 when it has none. The VM derives the call site of a call made
   * inside an action body from it. Set at brain startup.
   */
  uint32_t programCallSiteCount = 0;

  /** Brain variable slots, nil until stored. Sized by {@link bindSlots}. */
  Span<Value> variables{};

  /**
   * Brain-global System state slots backing `LOAD_SYSTEM_VAR` /
   * `STORE_SYSTEM_VAR`: one slot per registered System, indexed by the
   * linker-assigned store slot. Shared across all callsites, not reachable from
   * brain code, and written by reference (no deep copy) so a System's state
   * struct mutates in place. Nil until written; sized by {@link bindSlots}.
   */
  Span<Value> systemStore{};

  /**
   * Per-callsite host-state slots, keyed by call-site id. The dense tables cover
   * the call sites the program's pages list; {@link callSiteRecords} holds the
   * state of every other call site.
   */
  Span<Value> callSiteStates{};

  /** Present flags for {@link callSiteStates}; false reads as no state. */
  Span<bool> callSiteStatePresent{};

  /**
   * Bytecode-addressable per-callsite state slots backing `LOAD_CALLSITE_VAR` /
   * `STORE_CALLSITE_VAR`: a flat row-major pad of `callSiteCount` rows by
   * {@link callSiteSlotStride} columns, indexed by the active action's
   * call-site id and the operand slot index. Brain-instance-scoped: a slot
   * persists across action calls and page changes. Nil until written.
   */
  Span<Value> callSiteSlots{};

  /**
   * Columns per call site in {@link callSiteSlots}: the program's largest
   * callsite-var index plus one, 0 when the program uses no callsite vars.
   */
  uint32_t callSiteSlotStride = 0;

  /**
   * Whether each call site's persistent state has been allocated. Drives the
   * once-only action initializer hook: it fires the first time a call site is
   * activated and not again until {@link resetCallSite} drops that call site.
   * False until then.
   */
  Span<bool> callSiteAllocated{};

  /**
   * State of the call sites past the dense tables, or null when the host binds
   * none; a write to such a call site then fails `ErrorCode::HostError`.
   */
  CallSiteRecords* callSiteRecords = nullptr;

  /**
   * Whether a call-site state access has failed since the last
   * {@link takeCallSiteFault}; {@link callSiteFault} is the first failure.
   */
  bool callSiteFaulted = false;

  /** Code of the first failed call-site state access. Meaningful only when {@link callSiteFaulted}.
   */
  ErrorCode callSiteFault = ErrorCode::ScriptError;

  /**
   * Rule-scoped variable storage: an outer managed map keyed by rule funcId,
   * each value an inner managed map of variable name to value. Nil until the
   * first rule-variable write allocates the outer map; brain-instance-scoped
   * (persists across action calls, pages, and fibers). The garbage collector
   * reaches the whole structure as one root by marking this value.
   */
  Value ruleVarStores = kNilValue;

  /**
   * Rule-ancestor edges (child ruleFuncId -> parent ruleFuncId) of the loaded
   * program, bound once at startup. Rule-variable resolution walks this chain:
   * a read starts at the current rule and falls through to ancestors, so a
   * nested rule that never wrote a variable reads an enclosing rule's value.
   * Empty (no walk past the current rule) until bound.
   */
  Span<const RuleAncestor> ruleAncestors{};

  /**
   * Per-rule firing records indexed by rule funcId: the outcome of each rule's
   * most recent WHEN evaluation. Sized and initialized to
   * {@link RuleFiringState::DidFire} by {@link bindSlots}; empty until then, in
   * which case every read returns `DidFire` and every write is dropped.
   * Runtime-internal: the records are not serialized and not traced.
   */
  Span<RuleFiringState> ruleFiring{};

  /**
   * Per-rule watcher slots indexed by rule funcId: the pending rule-trigger
   * handle of the rule watching this one for completion, or
   * {@link kNoHandleId} when none does. A rule holds at most one. Sized and
   * emptied by {@link bindSlots}; empty until then, in which case every read
   * returns {@link kNoHandleId} and every write is dropped. Runtime-internal:
   * the slots are not serialized and not traced.
   */
  Span<uint32_t> ruleWatchers{};

  /**
   * Per-rule abandonment marks indexed by rule funcId: true once the rule's
   * current firing has lost a fiber to a fault or a cancellation anywhere in
   * its cluster. Cleared when the rule spawns its next firing. Sized and
   * cleared by {@link bindSlots}; empty until then, in which case every read
   * returns false and every write is dropped. Runtime-internal: the marks are
   * not serialized and not traced.
   */
  Span<bool> ruleAbandoned{};

  /**
   * Whether each rule's last completed WHEN check passed, indexed by rule
   * funcId. A `then` rule reads true from the moment its trigger runs. Sized and
   * cleared by {@link bindSlots}; empty until then, in which case every write is
   * dropped. Runtime-internal: not serialized and not traced.
   */
  Span<bool> rulePassing{};

  /**
   * The {@link currentTick} in which each rule last became new, indexed by rule
   * funcId, or 0, the ordinal of no think, when it has not. Sized and cleared
   * with {@link rulePassing}.
   */
  Span<uint32_t> ruleNewAtTick{};

  /**
   * Allocates the slot tables from `arena`: `variableCount` brain-variable
   * slots, `callSiteCount` per-callsite host-state slots (initially absent),
   * the `callSiteCount` by `callSiteSlotStride` bytecode callsite-var pad
   * (initialized to nil) plus its allocation flags, `systemCount` brain-global
   * System store slots (initialized to nil), and `ruleRecordCount` entries in
   * each per-rule table: firing records (initialized to
   * {@link RuleFiringState::DidFire}), watcher slots (empty), abandonment marks
   * (clear), and the two newness tables (clear). Returns false when the arena
   * cannot back them, leaving the tables empty.
   *
   * Each variable slot is seeded from the matching `variableInitValues` entry,
   * an index into `constValues` or {@link kNoVariableInit}. A slot with no
   * entry, or whose entry is the sentinel or a struct constant, is
   * initialized to nil; the caller must materialize a struct-constant slot's
   * seed after binding.
   */
  bool bindSlots(RegionArena& arena, uint32_t variableCount, uint32_t callSiteCount,
                 uint32_t slotStride = 0, uint32_t systemCount = 0, uint32_t ruleRecordCount = 0,
                 Span<const uint32_t> variableInitValues = {},
                 Span<const ConstValue> constValues = {}) {
    Value* vars = arena.allocate<Value>(variableCount);
    Value* states = arena.allocate<Value>(callSiteCount);
    bool* present = arena.allocate<bool>(callSiteCount);
    const uint32_t slotTotal = callSiteCount * slotStride;
    Value* slots = arena.allocate<Value>(slotTotal);
    bool* allocated = arena.allocate<bool>(callSiteCount);
    Value* sysSlots = arena.allocate<Value>(systemCount);
    RuleFiringState* firing = arena.allocate<RuleFiringState>(ruleRecordCount);
    uint32_t* watchers = arena.allocate<uint32_t>(ruleRecordCount);
    bool* abandoned = arena.allocate<bool>(ruleRecordCount);
    bool* passing = arena.allocate<bool>(ruleRecordCount);
    uint32_t* newAtTick = arena.allocate<uint32_t>(ruleRecordCount);
    if ((variableCount > 0 && vars == nullptr) ||
        (callSiteCount > 0 && (states == nullptr || present == nullptr || allocated == nullptr)) ||
        (slotTotal > 0 && slots == nullptr) || (systemCount > 0 && sysSlots == nullptr) ||
        (ruleRecordCount > 0 && (firing == nullptr || watchers == nullptr || abandoned == nullptr ||
                                 passing == nullptr || newAtTick == nullptr))) {
      return false;
    }
    for (uint32_t i = 0; i < variableCount; i++) {
      vars[i] = kNilValue;
      if (i >= variableInitValues.size()) {
        continue;
      }
      const uint32_t initIdx = variableInitValues[i];
      if (initIdx == kNoVariableInit || initIdx >= constValues.size()) {
        continue;
      }
      Value seeded = kNilValue;
      if (constValueToRuntime(constValues[initIdx], seeded)) {
        vars[i] = seeded;
      }
    }
    for (uint32_t i = 0; i < slotTotal; i++) {
      slots[i] = kNilValue;
    }
    for (uint32_t i = 0; i < systemCount; i++) {
      sysSlots[i] = kNilValue;
    }
    for (uint32_t i = 0; i < ruleRecordCount; i++) {
      firing[i] = RuleFiringState::DidFire;
      watchers[i] = kNoHandleId;
      abandoned[i] = false;
    }
    rulePassing = {passing, ruleRecordCount};
    ruleNewAtTick = {newAtTick, ruleRecordCount};
    resetRuleNewness();
    variables = {vars, variableCount};
    callSiteStates = {states, callSiteCount};
    callSiteStatePresent = {present, callSiteCount};
    callSiteSlots = {slots, slotTotal};
    callSiteSlotStride = slotStride;
    callSiteAllocated = {allocated, callSiteCount};
    systemStore = {sysSlots, systemCount};
    ruleFiring = {firing, ruleRecordCount};
    ruleWatchers = {watchers, ruleRecordCount};
    ruleAbandoned = {abandoned, ruleRecordCount};
    return true;
  }

  /**
   * The outcome of `ruleFuncId`'s most recent completed WHEN evaluation.
   * Returns {@link RuleFiringState::DidFire} when no rule is in scope, the
   * records are unbound, or `ruleFuncId` is past the record table -- a rule that
   * never wrote a record reads as fired.
   */
  RuleFiringState ruleFiringState(uint32_t ruleFuncId) const {
    if (ruleFuncId == kNoFuncId || ruleFuncId >= ruleFiring.size()) {
      return RuleFiringState::DidFire;
    }
    return ruleFiring[ruleFuncId];
  }

  /**
   * Records `state` for `ruleFuncId`. A no-op when no rule is in scope, the
   * records are unbound, or `ruleFuncId` is past the record table.
   */
  void setRuleFiringState(uint32_t ruleFuncId, RuleFiringState state) {
    if (ruleFuncId == kNoFuncId || ruleFuncId >= ruleFiring.size()) {
      return;
    }
    ruleFiring[ruleFuncId] = state;
  }

  /**
   * The pending rule-trigger handle watching `ruleFuncId` for completion, or
   * {@link kNoHandleId} when the slot is empty, no rule is in scope, or the
   * slots are unbound.
   */
  uint32_t ruleWatcher(uint32_t ruleFuncId) const {
    if (ruleFuncId == kNoFuncId || ruleFuncId >= ruleWatchers.size()) {
      return kNoHandleId;
    }
    return ruleWatchers[ruleFuncId];
  }

  /**
   * Parks `handleId` in `ruleFuncId`'s watcher slot, replacing whatever it
   * held. A no-op when no rule is in scope or the slots are unbound.
   */
  void setRuleWatcher(uint32_t ruleFuncId, uint32_t handleId) {
    if (ruleFuncId == kNoFuncId || ruleFuncId >= ruleWatchers.size()) {
      return;
    }
    ruleWatchers[ruleFuncId] = handleId;
  }

  /** Empties `ruleFuncId`'s watcher slot. */
  void clearRuleWatcher(uint32_t ruleFuncId) { setRuleWatcher(ruleFuncId, kNoHandleId); }

  /**
   * True when `ruleFuncId`'s current firing lost a fiber to a fault or a
   * cancellation anywhere in its cluster. False when no rule is in scope or the
   * marks are unbound.
   */
  bool isRuleAbandoned(uint32_t ruleFuncId) const {
    if (ruleFuncId == kNoFuncId || ruleFuncId >= ruleAbandoned.size()) {
      return false;
    }
    return ruleAbandoned[ruleFuncId];
  }

  /**
   * Records that `ruleFuncId`'s current firing was abandoned. A no-op when no
   * rule is in scope or the marks are unbound.
   */
  void markRuleAbandoned(uint32_t ruleFuncId) {
    if (ruleFuncId == kNoFuncId || ruleFuncId >= ruleAbandoned.size()) {
      return;
    }
    ruleAbandoned[ruleFuncId] = true;
  }

  /**
   * Drops `ruleFuncId`'s abandonment mark, which its next firing begins
   * without.
   */
  void clearRuleAbandoned(uint32_t ruleFuncId) {
    if (ruleFuncId == kNoFuncId || ruleFuncId >= ruleAbandoned.size()) {
      return;
    }
    ruleAbandoned[ruleFuncId] = false;
  }

  /**
   * Records that a WHEN check of `ruleFuncId` completed in the current think,
   * and whether it passed: one that passes after one that did not makes the rule
   * new in this think. Do not call it for an `otherwise` rule whose expression
   * was not evaluated because a rule above it in its ladder fired. A no-op when
   * no rule is in scope or the tables are unbound. Mirrors `recordCheck` of
   * `IRuleNewnessServices` in
   * external/wendoo-lang/packages/core/src/runtime/services.ts.
   */
  void recordRuleCheck(uint32_t ruleFuncId, bool passed) {
    if (ruleFuncId == kNoFuncId || ruleFuncId >= rulePassing.size()) {
      return;
    }
    if (passed && !rulePassing[ruleFuncId]) {
      ruleNewAtTick[ruleFuncId] = currentTick;
    }
    rulePassing[ruleFuncId] = passed;
  }

  /**
   * Makes a `then` rule exactly as new in the current think as `subjectFuncId`,
   * the rule it follows. Call it each time the `then` rule starts to evaluate;
   * the check that follows makes the rule no newer. A no-op when no rule is in
   * scope or the tables are unbound. Mirrors `followSubject` of
   * `IRuleNewnessServices`.
   */
  void followRuleSubject(uint32_t ruleFuncId, uint32_t subjectFuncId) {
    if (ruleFuncId == kNoFuncId || ruleFuncId >= rulePassing.size()) {
      return;
    }
    // Held as passing, so the check that follows does not make the rule new.
    rulePassing[ruleFuncId] = true;
    if (isRuleNew(subjectFuncId)) {
      ruleNewAtTick[ruleFuncId] = currentTick;
    }
  }

  /**
   * True when `ruleFuncId`, or a rule that encloses it per
   * {@link ruleAncestors}, became new in the current think. False for
   * {@link kNoFuncId}: code outside every rule is never new. Mirrors `isNew` of
   * `IRuleNewnessServices`.
   */
  bool isRuleNew(uint32_t ruleFuncId) const;

  /**
   * True when the rule in scope is new in the current think. The body of an
   * asynchronous bytecode action, which starts in a later think than its
   * dispatch, is as new as its rule was at the dispatch. Mirrors
   * `isCurrentRuleNew` in external/wendoo-lang/packages/core/src/runtime/context.ts.
   */
  bool isCurrentRuleNew() const {
    if (currentRuleFuncId != kNoFuncId && currentActionBody != ActionBodyNewness::NoBody) {
      return currentActionBody == ActionBodyNewness::New;
    }
    return isRuleNew(currentRuleFuncId);
  }

  /** Forgets every rule's checks, so that the next one of each rule counts as its first. */
  void resetRuleNewness() {
    for (uint32_t i = 0; i < rulePassing.size(); i++) {
      rulePassing[i] = false;
      ruleNewAtTick[i] = 0;
    }
  }

  /**
   * Reads bytecode callsite-var slot `idx` of `callSiteId`; nil when the slot is
   * unwritten or past the slot stride.
   */
  Value callSiteSlot(uint32_t callSiteId, uint32_t idx) const;

  /**
   * Writes bytecode callsite-var slot `idx` of `callSiteId`. Requires `idx` <
   * {@link callSiteSlotStride}. Returns false, with the failure recorded for
   * {@link takeCallSiteFault}, when the call site's state cannot be backed.
   */
  bool setCallSiteSlot(uint32_t callSiteId, uint32_t idx, const Value& value);

  /**
   * Marks `callSiteId`'s persistent state allocated, returning true when this
   * call allocated it (when the action's one-time initializer hook must run)
   * and false when it was already allocated. Also returns false, with the
   * failure recorded for {@link takeCallSiteFault}, when the call site's state
   * cannot be backed.
   */
  bool ensureCallSite(uint32_t callSiteId);

  /**
   * Drops `callSiteId`'s whole record: its host state, and every bytecode
   * callsite-var slot it holds. The next {@link ensureCallSite} for this
   * call site returns true, so the action's one-time initializer hook runs
   * again on the call site's next activation. Other call sites are untouched.
   */
  void resetCallSite(uint32_t callSiteId);

  /**
   * True when the current call site holds host state. With no call site bound
   * the read is refused: it returns false and records `ErrorCode::ScriptError`
   * for {@link takeCallSiteFault}.
   */
  bool hasCallSiteState() { return currentCallSiteState() != nullptr; }

  /** The host state of the current call site; nil when {@link hasCallSiteState} is false. */
  const Value& callSiteState();

  /**
   * Writes the host state of the current call site. Returns false, changing
   * nothing, when the write fails: `ErrorCode::ScriptError` with no call site
   * bound, `ErrorCode::StackOverflow` when the region cannot back the call
   * site's state. The failure is recorded for {@link takeCallSiteFault}, so the
   * VM faults the dispatching fiber whether or not the body checks the result.
   */
  bool setCallSiteState(const Value& value);

  /**
   * Drops the host state of the current call site. With no call site bound it
   * changes nothing and records `ErrorCode::ScriptError` for
   * {@link takeCallSiteFault}.
   */
  void clearCallSiteState();

  /**
   * Whether a call-site state access has failed since the last call, writing
   * the first failure's code to `code` and forgetting it.
   */
  bool takeCallSiteFault(ErrorCode& code);

private:
  bool hasDenseCallSite(uint32_t callSiteId) const { return callSiteId < callSiteAllocated.size(); }

  CallSiteRecord* findCallSiteRecord(uint32_t callSiteId) const;

  // The record of a call site past the dense tables, created on demand, or
  // nullptr with the failure recorded.
  CallSiteRecord* callSiteRecordForWrite(uint32_t callSiteId);

  // The current call site's host state, or nullptr when it holds none.
  const Value* currentCallSiteState();

  // False, with ScriptError recorded, when no call site is bound.
  bool requireCallSite();

  // Records a failed access; the first failure wins until it is taken.
  void failCallSiteAccess(ErrorCode code);
};

} // namespace wendoo
