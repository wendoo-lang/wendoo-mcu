#include "core/runtime/duration-ms.h"

namespace wendoo {

// Defined out of line, so a caller that adds the result to a time cannot fuse
// this multiply into its add and skip the product's own rounding.
mc_number_t durationMs(mc_number_t seconds) {
  const mc_number_t milliseconds = seconds * 1000.0f;
  return milliseconds;
}

} // namespace wendoo
