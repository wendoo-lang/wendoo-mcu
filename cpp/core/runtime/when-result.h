#pragma once

#include "core/runtime/execution-context.h"
#include "core/runtime/managed-heap.h"
#include "core/runtime/mc-number.h"
#include "core/runtime/program.h"
#include "core/runtime/rule-var-store.h"
#include "core/runtime/value.h"

namespace wendoo {

/**
 * Reserved rule-variable key under which the VM stores each rule's WHEN result
 * at WHEN_END. It is a number key, while author-declared rule variables are
 * always string-named, so it can never collide with one.
 */
inline constexpr mc_number_t kWhenResultRuleVarKey = -1.0f;

/**
 * The value the WHEN side of the in-scope rule last evaluated to, captured into
 * the reserved {@link kWhenResultRuleVarKey} rule variable at WHEN_END. This is
 * the reserved-key case of a rule-variable read: it routes through
 * {@link ruleVarGet}, which walks the rule-ancestor chain, so a rule with no
 * WHEN condition (which captures no result) falls through to the nearest
 * enclosing rule that has one. Returns nil when no rule is in scope or no rule on
 * the chain has captured a result. Mirrors `getWhenResult` in
 * external/wendoo-lang/packages/core/src/runtime/context.ts, which reads the
 * same reserved key through the rule-variable getter `getByName`.
 */
inline Value getWhenResult(const ExecutionContext& ctx, const ManagedHeap& heap) {
  const MapKey nameKey{true, false, kWhenResultRuleVarKey, 0};
  return ruleVarGet(ctx, heap, ctx.currentRuleFuncId, nameKey);
}

/**
 * Drops `ruleFuncId`'s own WHEN result, so {@link getWhenResult} in that rule
 * reads the nearest enclosing rule's. A no-op when the rule holds none or no
 * rule is in scope. Mirrors the `clearByName` call of `execWhenStart` in
 * external/wendoo-lang/packages/core/src/runtime/vm.ts.
 */
inline void clearWhenResult(const ExecutionContext& ctx, ManagedHeap& heap, uint32_t ruleFuncId) {
  if (ruleFuncId == kNoFuncId || !ctx.ruleVarStores.isMap()) {
    return;
  }
  const MapObject* outer = heap.map(ctx.ruleVarStores);
  const MapKey ruleKey{true, false, static_cast<mc_number_t>(ruleFuncId), 0};
  if (heap.mapHas(outer, ruleKey)) {
    heap.mapDelete(heap.map(heap.mapGet(outer, ruleKey)),
                   MapKey{true, false, kWhenResultRuleVarKey, 0});
  }
}

} // namespace wendoo
