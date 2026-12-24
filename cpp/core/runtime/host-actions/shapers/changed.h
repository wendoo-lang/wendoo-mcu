#pragma once

#include "core/platform/span.h"
#include "core/runtime/execution-context.h"
#include "core/runtime/value.h"

namespace wendoo {

/**
 * Page-activation hook of the `changed` shaper: forgets the sample kept, so the
 * next sample is a first one.
 */
void changedPageEntered(void* hostData, ExecutionContext& ctx);

/**
 * Shaper body: false on the first sample after a reset. After it, without a
 * number `by`, true when the input is not the same value as the sample before.
 * With one and a number input, true when the input has moved from the reference
 * by more than 0 and at least the amount; the reference is the first sample,
 * then each input that reads true, and a not-a-number reference is replaced by
 * the next input.
 *
 * `hostData` is the bound {@link CoreHostActionEnv}, whose heap resolves string
 * content; the call-site state is the sample or reference kept. Mirrors the TS
 * `changed` shaper.
 */
Value execChanged(void* hostData, ExecutionContext& ctx, Span<const Value> args);

} // namespace wendoo
