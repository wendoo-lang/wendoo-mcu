#pragma once

#include "core/platform/span.h"
#include "core/runtime/execution-context.h"
#include "core/runtime/value.h"

namespace wendoo {

/**
 * Page-activation hook of the `sustained` shaper: starts with no run of true
 * samples.
 */
void sustainedPageEntered(void* hostData, ExecutionContext& ctx);

/**
 * Shaper body: true on a sample whose bit is true when `ctx.time` is the
 * duration (seconds, default 1) or more after the sample that began the current
 * run of true samples; a false bit ends the run and gives false. A duration that
 * is not a number gives false, though the bit begins or ends the run.
 *
 * The call-site state is the time the run began, absent when there is none.
 * Mirrors the TS `sustained` shaper.
 */
Value execSustained(void* hostData, ExecutionContext& ctx, Span<const Value> args);

} // namespace wendoo
