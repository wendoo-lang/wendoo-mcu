#pragma once

#include "core/platform/span.h"
#include "core/runtime/execution-context.h"
#include "core/runtime/value.h"

namespace wendoo {

/** Page-activation hook of the `threshold` shaper: holds the false side. */
void thresholdPageEntered(void* hostData, ExecutionContext& ctx);

/**
 * Shaper body: true at or above the rise bound (`above`, default 0.5), false at
 * or below the fall bound (`below`, default the rise bound less a tenth of its
 * magnitude), and the side held before otherwise. The rise check wins a sample
 * both claim. Requires a number signal.
 *
 * The call-site state is the held side. Mirrors the TS `threshold` shaper.
 */
Value execThreshold(void* hostData, ExecutionContext& ctx, Span<const Value> args);

} // namespace wendoo
