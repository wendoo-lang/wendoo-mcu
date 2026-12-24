#pragma once

#include "core/platform/span.h"
#include "core/runtime/execution-context.h"
#include "core/runtime/value.h"

namespace wendoo {

/**
 * Shaper body: the input remapped linearly from the input range (`from`, default
 * 0, up to the input `to`) onto the output range (`as`, default 0, up to the
 * output `to`, default 1), each step rounded on its own. An input range of zero
 * width gives the output's low end, and an input at or past an end of the input
 * range gives the output's end exactly. Nil when the input `to` is not a number.
 * Requires a number signal and keeps no state. Mirrors the TS `mapped` shaper.
 */
Value execMapped(void* hostData, ExecutionContext& ctx, Span<const Value> args);

} // namespace wendoo
