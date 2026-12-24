#pragma once

#include "core/platform/span.h"
#include "core/runtime/execution-context.h"
#include "core/runtime/host-actions/core-host-action-env.h"
#include "core/runtime/mc-number.h"
#include "core/runtime/random-stream.h"
#include "core/runtime/value.h"

namespace wendoo {

/**
 * The largest number below 1 the profile holds. Mirrors `largestBelowOne` of the
 * f32 profile in external/wendoo-lang/packages/core/src/runtime/profile-numerics.ts.
 */
inline constexpr mc_number_t kLargestBelowOne = 1.0f - 1.0f / 16777216.0f;

/**
 * Sensor body: the next number of the bound random stream. A draw that rounds to
 * 1 reads as {@link kLargestBelowOne}, so every reading is in `[0, 1)`.
 * `hostData` is the bound {@link CoreHostActionEnv}. Mirrors the TS random sensor
 * over `app.rng`.
 */
inline Value execRandom(void* hostData, ExecutionContext& ctx, Span<const Value> args) {
  static_cast<void>(ctx);
  static_cast<void>(args);
  CoreHostActionEnv& env = *static_cast<CoreHostActionEnv*>(hostData);
  const mc_number_t draw = env.rng->next();
  return Value::number(draw == 1.0f ? kLargestBelowOne : draw);
}

} // namespace wendoo
