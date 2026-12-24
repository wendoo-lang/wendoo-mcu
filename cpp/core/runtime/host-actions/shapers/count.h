#pragma once

#include "core/platform/span.h"
#include "core/runtime/execution-context.h"
#include "core/runtime/value.h"

namespace wendoo {

/**
 * Page-activation hook of the `count` shaper: starts the count at 0, with the
 * bit before the next sample counted as false.
 */
void countPageEntered(void* hostData, ExecutionContext& ctx);

/**
 * Shaper body: the number of samples whose bit is true where the sample before
 * was not, this one included.
 *
 * `hostData` is the bound {@link CoreHostActionEnv}; the call-site state is a
 * two-element list `[rises, previous]`. Gives 0 and keeps nothing when the heap
 * cannot back the list. Mirrors the TS `count` shaper.
 */
Value execCount(void* hostData, ExecutionContext& ctx, Span<const Value> args);

} // namespace wendoo
