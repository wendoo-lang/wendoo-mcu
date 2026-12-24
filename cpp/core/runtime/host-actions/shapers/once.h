#pragma once

#include "core/platform/span.h"
#include "core/runtime/execution-context.h"
#include "core/runtime/value.h"

namespace wendoo {

/**
 * Page-activation hook of the `once` shaper: counts the bit before the next
 * sample as false.
 */
void oncePageEntered(void* hostData, ExecutionContext& ctx);

/**
 * Shaper body: true on a sample whose bit is true where the sample before was
 * not, else false. The call-site state is the bit last read. Mirrors the TS
 * `once` shaper.
 */
Value execOnce(void* hostData, ExecutionContext& ctx, Span<const Value> args);

} // namespace wendoo
