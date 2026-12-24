#pragma once

#include <cstdint>

#include "core/platform/span.h"
#include "core/runtime/mc-number.h"
#include "core/runtime/value.h"

namespace wendoo {

/** Arg slot of the duration (seconds) of a shaper that runs on the clock. */
inline constexpr uint32_t kTimingDurationSlot = 1;

/**
 * Reads the duration argument in {@link kTimingDurationSlot} of `args` into
 * `out`, in milliseconds: `defaultSeconds` when it is left out (absent or nil),
 * else its number of seconds, either converted by `durationMs`. Returns false,
 * leaving `out` untouched, when the argument is not a number (NaN included).
 * Mirrors `timingDurationMs` in
 * external/wendoo-lang/packages/core/src/runtime/shapers/duration.ts.
 */
bool timingDurationMs(Span<const Value> args, mc_number_t defaultSeconds, mc_number_t& out);

} // namespace wendoo
