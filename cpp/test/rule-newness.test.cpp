/**
 * Which rules are new in a think, as the execution context keeps it. Mirrors
 * `createRuleNewnessServices` in
 * external/wendoo-lang/packages/core/src/runtime/rule-services.ts; the takeover
 * fixtures of trace-parity.test.cpp cover the WHEN gates, the rule trigger and
 * the page lifecycle that write it.
 */

#include "doctest/doctest.h"

#include "core/runtime/execution-context.h"
#include "core/runtime/program.h"
#include "core/runtime/region-arena.h"

#include <array>
#include <cstdint>

using wendoo::ActionBodyNewness;
using wendoo::ExecutionContext;
using wendoo::kNoFuncId;
using wendoo::RegionArena;
using wendoo::RuleAncestor;
using wendoo::Span;

namespace {

/** Two root rules, a child of the first, and a child of that child. */
constexpr uint32_t kFirst = 0;
constexpr uint32_t kChild = 1;
constexpr uint32_t kGrandchild = 2;
constexpr uint32_t kSecond = 3;
constexpr uint32_t kRuleCount = 4;

/** A context in its first think, with the newness tables bound and the tree above declared. */
struct NewnessContext {
  NewnessContext() : arena(Span<uint8_t>(storage.data(), storage.size())) {
    REQUIRE(ctx.bindSlots(arena, 0, 0, 0, 0, kRuleCount));
    ctx.ruleAncestors = {ancestors.data(), ancestors.size()};
    ctx.currentTick = 1;
  }

  std::array<uint8_t, 256> storage;
  std::array<RuleAncestor, 2> ancestors{{{kChild, kFirst}, {kGrandchild, kChild}}};
  RegionArena arena;
  ExecutionContext ctx;
};

} // namespace

TEST_CASE("a rule is new in the think its check passes after one that did not") {
  NewnessContext fixture;
  ExecutionContext& ctx = fixture.ctx;
  ctx.recordRuleCheck(kFirst, true);
  ctx.recordRuleCheck(kSecond, false);
  CHECK(ctx.isRuleNew(kFirst));
  CHECK_FALSE(ctx.isRuleNew(kSecond));

  ctx.currentTick = 2;
  ctx.recordRuleCheck(kFirst, true);
  ctx.recordRuleCheck(kSecond, true);
  CHECK_FALSE(ctx.isRuleNew(kFirst));
  CHECK(ctx.isRuleNew(kSecond));

  ctx.currentTick = 3;
  ctx.recordRuleCheck(kFirst, false);
  ctx.currentTick = 4;
  ctx.recordRuleCheck(kFirst, true);
  CHECK(ctx.isRuleNew(kFirst));
}

TEST_CASE("a rule is new while a rule that encloses it is") {
  NewnessContext fixture;
  ExecutionContext& ctx = fixture.ctx;
  ctx.recordRuleCheck(kFirst, true);
  CHECK(ctx.isRuleNew(kGrandchild));
  CHECK_FALSE(ctx.isRuleNew(kSecond));
  ctx.currentRuleFuncId = kGrandchild;
  CHECK(ctx.isCurrentRuleNew());

  ctx.currentTick = 2;
  CHECK_FALSE(ctx.isRuleNew(kGrandchild));
}

TEST_CASE("a rule that follows another is exactly as new as its subject") {
  NewnessContext fixture;
  ExecutionContext& ctx = fixture.ctx;
  ctx.recordRuleCheck(kFirst, true);
  ctx.followRuleSubject(kSecond, kFirst);
  ctx.recordRuleCheck(kSecond, false);
  CHECK(ctx.isRuleNew(kSecond));

  // Its own check passing after one that failed does not make it new.
  ctx.currentTick = 2;
  ctx.recordRuleCheck(kFirst, true);
  ctx.followRuleSubject(kSecond, kFirst);
  ctx.recordRuleCheck(kSecond, true);
  CHECK_FALSE(ctx.isRuleNew(kSecond));
}

TEST_CASE("a reset makes the next check of every rule count as its first") {
  NewnessContext fixture;
  ExecutionContext& ctx = fixture.ctx;
  ctx.recordRuleCheck(kFirst, true);
  ctx.resetRuleNewness();
  CHECK_FALSE(ctx.isRuleNew(kFirst));

  ctx.currentTick = 2;
  ctx.recordRuleCheck(kFirst, true);
  CHECK(ctx.isRuleNew(kFirst));
}

TEST_CASE("an asynchronous action body answers for its rule") {
  NewnessContext fixture;
  ExecutionContext& ctx = fixture.ctx;
  ctx.recordRuleCheck(kFirst, true);
  ctx.currentRuleFuncId = kFirst;
  ctx.currentActionBody = ActionBodyNewness::NotNew;
  CHECK_FALSE(ctx.isCurrentRuleNew());

  ctx.currentTick = 2;
  CHECK_FALSE(ctx.isRuleNew(kFirst));
  ctx.currentActionBody = ActionBodyNewness::New;
  CHECK(ctx.isCurrentRuleNew());
}

TEST_CASE("code outside every rule is never new") {
  NewnessContext fixture;
  fixture.ctx.recordRuleCheck(kNoFuncId, true);
  CHECK_FALSE(fixture.ctx.isCurrentRuleNew());
  // A page hook runs outside every rule, after the slice of some action body.
  fixture.ctx.currentActionBody = ActionBodyNewness::New;
  CHECK_FALSE(fixture.ctx.isCurrentRuleNew());
}
