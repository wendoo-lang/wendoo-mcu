#pragma once

#include <array>
#include <cstdint>

#include "core/runtime/core-host-actions.h"
#include "core/runtime/host-action.h"
#include "core/runtime/host-actions/actuators/restart-page.h"
#include "core/runtime/host-actions/actuators/switch-page.h"
#include "core/runtime/host-actions/actuators/yield.h"
#include "core/runtime/host-actions/core-host-action-env.h"
#include "core/runtime/host-actions/sensors/current-page.h"
#include "core/runtime/host-actions/sensors/on-page-entered.h"
#include "core/runtime/host-actions/sensors/otherwise.h"
#include "core/runtime/host-actions/sensors/previous-page.h"
#include "core/runtime/host-actions/sensors/random.h"
#include "core/runtime/host-actions/sensors/rule-trigger.h"
#include "core/runtime/host-actions/sensors/timeout.h"
#include "core/runtime/host-actions/shapers/changed.h"
#include "core/runtime/host-actions/shapers/cooldown.h"
#include "core/runtime/host-actions/shapers/count.h"
#include "core/runtime/host-actions/shapers/invert.h"
#include "core/runtime/host-actions/shapers/latch.h"
#include "core/runtime/host-actions/shapers/linger.h"
#include "core/runtime/host-actions/shapers/mapped.h"
#include "core/runtime/host-actions/shapers/nth.h"
#include "core/runtime/host-actions/shapers/once.h"
#include "core/runtime/host-actions/shapers/ramp.h"
#include "core/runtime/host-actions/shapers/smoothed.h"
#include "core/runtime/host-actions/shapers/sustained.h"
#include "core/runtime/host-actions/shapers/threshold.h"
#include "core/runtime/host-actions/shapers/toggle.h"

namespace wendoo {

/** Number of core host-action bindings the table holds. */
inline constexpr uint32_t kCoreHostActionBindingCount = 24;

/**
 * Builds the core host-action binding table over `env`, one entry per core
 * sensor, actuator and shaper. Each body lives in its own unit under
 * `core/runtime/host-actions/{actuators,sensors,shapers}/`. `env` must outlive
 * every dispatch through the table.
 */
inline std::array<HostActionBinding, kCoreHostActionBindingCount>
makeCoreHostActionBindings(CoreHostActionEnv& env) {
  return {{
      {CoreHostActions::SwitchPage.actionId, &execSwitchPage, nullptr, &env},
      {CoreHostActions::RestartPage.actionId, &execRestartPage, nullptr, &env},
      {CoreHostActions::Yield.actionId, &execYield, nullptr, &env},
      {CoreHostActions::Random.actionId, &execRandom, nullptr, &env},
      {CoreHostActions::OnPageEntered.actionId, &execOnPageEntered, &onPageEnteredPageEntered,
       &env},
      {CoreHostActions::Timeout.actionId, &execTimeout, &timeoutPageEntered, &env},
      {CoreHostActions::CurrentPage.actionId, &execCurrentPage, nullptr, &env},
      {CoreHostActions::PreviousPage.actionId, &execPreviousPage, nullptr, &env},
      {CoreHostActions::Otherwise.actionId, &execOtherwise, nullptr, &env},
      // A rule holds at most one watcher, and a trigger handle lives only in a
      // watcher slot, so the live count is bounded by the program's rule count.
      {CoreHostActions::RuleTrigger.actionId, nullptr, nullptr, &env, &execRuleTrigger, true},
      {CoreHostActions::Once.actionId, &execOnce, &oncePageEntered, &env},
      {CoreHostActions::Threshold.actionId, &execThreshold, &thresholdPageEntered, &env},
      {CoreHostActions::Count.actionId, &execCount, &countPageEntered, &env},
      {CoreHostActions::Invert.actionId, &execInvert, nullptr, &env},
      {CoreHostActions::Latch.actionId, &execLatch, &latchPageEntered, &env},
      {CoreHostActions::Toggle.actionId, &execToggle, &togglePageEntered, &env},
      {CoreHostActions::Nth.actionId, &execNth, &nthPageEntered, &env},
      {CoreHostActions::Sustained.actionId, &execSustained, &sustainedPageEntered, &env},
      {CoreHostActions::Linger.actionId, &execLinger, &lingerPageEntered, &env},
      {CoreHostActions::Cooldown.actionId, &execCooldown, &cooldownPageEntered, &env},
      {CoreHostActions::Mapped.actionId, &execMapped, nullptr, &env},
      {CoreHostActions::Changed.actionId, &execChanged, &changedPageEntered, &env},
      {CoreHostActions::Smoothed.actionId, &execSmoothed, &smoothedPageEntered, &env},
      {CoreHostActions::Ramp.actionId, &execRamp, &rampPageEntered, &env},
  }};
}

} // namespace wendoo
