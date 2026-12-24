#pragma once

#include "core/platform/span.h"
#include "core/runtime/execution-context.h"
#include "core/runtime/value.h"

namespace wendoo {

/** Page-activation hook of the `latch` shaper: releases the held bit. */
void latchPageEntered(void* hostData, ExecutionContext& ctx);

/**
 * Shaper body: true from the first sample whose bit is true, and on every
 * sample after it until the state is reset. The call-site state is the held
 * bit. Mirrors the TS `latch` shaper.
 */
Value execLatch(void* hostData, ExecutionContext& ctx, Span<const Value> args);

} // namespace wendoo
