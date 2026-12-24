#pragma once

#include "core/platform/span.h"
#include "core/runtime/execution-context.h"
#include "core/runtime/value.h"

namespace wendoo {

/**
 * Page-activation hook of the `nth` shaper: starts the count at 0, with the bit
 * before the next sample counted as false.
 */
void nthPageEntered(void* hostData, ExecutionContext& ctx);

/**
 * Shaper body: true on a sample whose bit is true where the sample before was
 * not and that brings the count of such samples to `n` (default 2) or more,
 * which starts the count at 0 again; false on every other sample. An `n` that is
 * not a number counts nothing and gives false, though the bit is read.
 *
 * `hostData` is the bound {@link CoreHostActionEnv}; the call-site state is a
 * two-element list `[count, previous]`. Gives false and keeps nothing when the
 * heap cannot back the list. Mirrors the TS `nth` shaper.
 */
Value execNth(void* hostData, ExecutionContext& ctx, Span<const Value> args);

} // namespace wendoo
