#pragma once

#include "core/runtime/mc-number.h"

namespace wendoo {

/**
 * The milliseconds a duration of `seconds` is: `seconds * 1000` rounded to the
 * profile's precision, keeping any fraction of a millisecond. Mirrors
 * `durationMs` in
 * external/wendoo-lang/packages/core/src/runtime/duration-ms.ts.
 */
mc_number_t durationMs(mc_number_t seconds);

} // namespace wendoo
