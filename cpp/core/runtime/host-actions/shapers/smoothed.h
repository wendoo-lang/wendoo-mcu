#pragma once

#include "core/platform/span.h"
#include "core/runtime/execution-context.h"
#include "core/runtime/value.h"

namespace wendoo {

/**
 * Page-activation hook of the `smoothed` shaper: forgets the line kept, so the
 * next sample is a first one.
 */
void smoothedPageEntered(void* hostData, ExecutionContext& ctx);

/**
 * Shaper body: a straight line from where the output stands to the input,
 * arriving one duration (seconds, default 0.5) after the input last changed. A
 * first sample, a duration that is not a number, or a line gone not-a-number
 * starts the line at the input and gives it; a duration of 0 or below gives a
 * changed input at once. Requires a number signal.
 *
 * `hostData` is the bound {@link CoreHostActionEnv}; the call-site state is a
 * three-element list `[from, to, since]`. Gives the input and keeps nothing when
 * the heap cannot back the list. Mirrors the TS `smoothed` shaper.
 */
Value execSmoothed(void* hostData, ExecutionContext& ctx, Span<const Value> args);

} // namespace wendoo
