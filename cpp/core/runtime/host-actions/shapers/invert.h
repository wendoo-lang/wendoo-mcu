#pragma once

#include "core/platform/span.h"
#include "core/runtime/execution-context.h"
#include "core/runtime/value.h"

namespace wendoo {

/**
 * Shaper body: true on a sample whose bit is false, false on one whose bit is
 * true. Keeps no state. Mirrors the TS `invert` shaper.
 */
Value execInvert(void* hostData, ExecutionContext& ctx, Span<const Value> args);

} // namespace wendoo
