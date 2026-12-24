#pragma once

#include "core/platform/span.h"
#include "core/runtime/execution-context.h"
#include "core/runtime/value.h"

namespace wendoo {

/** Page-activation hook of the `linger` shaper: starts with no true sample. */
void lingerPageEntered(void* hostData, ExecutionContext& ctx);

/**
 * Shaper body: true on a sample whose bit is true, and on a false one while
 * `ctx.time` is less than the duration (seconds, default 1) after the last true
 * sample. A duration that is not a number gives false, though a true bit is
 * kept.
 *
 * The call-site state is the time of the last true sample, absent when there is
 * none. Mirrors the TS `linger` shaper.
 */
Value execLinger(void* hostData, ExecutionContext& ctx, Span<const Value> args);

} // namespace wendoo
