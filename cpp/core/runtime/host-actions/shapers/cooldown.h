#pragma once

#include "core/platform/span.h"
#include "core/runtime/execution-context.h"
#include "core/runtime/value.h"

namespace wendoo {

/** Page-activation hook of the `cooldown` shaper: starts with no sample passed. */
void cooldownPageEntered(void* hostData, ExecutionContext& ctx);

/**
 * Shaper body: true on a sample whose bit is true when no sample has passed
 * since the reset or `ctx.time` is the duration (seconds, default 1) or more
 * after the last that did; that sample passes. False on every other sample. A
 * duration that is not a number gives false and passes nothing.
 *
 * The call-site state is the time of the last sample passed, absent when there
 * is none. Mirrors the TS `cooldown` shaper.
 */
Value execCooldown(void* hostData, ExecutionContext& ctx, Span<const Value> args);

} // namespace wendoo
