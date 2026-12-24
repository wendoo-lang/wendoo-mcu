#pragma once

#include "core/platform/span.h"
#include "core/runtime/execution-context.h"
#include "core/runtime/value.h"

namespace wendoo {

/**
 * Page-activation hook of the `toggle` shaper: switches the held bit off and
 * counts the bit before the next sample as false.
 */
void togglePageEntered(void* hostData, ExecutionContext& ctx);

/**
 * Shaper body: the held bit, flipped on a sample whose bit is true where the
 * sample before was not. The call-site state is one number holding the held bit
 * and the bit last read. Mirrors the TS `toggle` shaper.
 */
Value execToggle(void* hostData, ExecutionContext& ctx, Span<const Value> args);

} // namespace wendoo
