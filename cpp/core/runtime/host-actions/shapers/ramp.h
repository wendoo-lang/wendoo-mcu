#pragma once

#include "core/platform/span.h"
#include "core/runtime/execution-context.h"
#include "core/runtime/value.h"

namespace wendoo {

/** Page-activation hook of the `ramp` shaper: starts with no rise kept. */
void rampPageEntered(void* hostData, ExecutionContext& ctx);

/**
 * Shaper body: 0 on a sample whose bit is false, which forgets the rise; on a
 * true sample, the share of the duration (seconds, default 1) elapsed since the
 * rise, 1 once it is all elapsed. A duration that is not a number gives 0 and
 * keeps the rise.
 *
 * The call-site state is the time the bit rose, absent while it is false.
 * Mirrors the TS `ramp` shaper.
 */
Value execRamp(void* hostData, ExecutionContext& ctx, Span<const Value> args);

} // namespace wendoo
