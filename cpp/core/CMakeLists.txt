# The host-agnostic runtime library. Builds with exceptions and RTTI off; all
# error propagation is by Status/Result return values.
add_library(wendoo-core STATIC
  codec/program-reader.cpp
  runtime/binary32-format.cpp
  runtime/binary32-parse.cpp
  runtime/binary32-transcendental.cpp
  runtime/brain-runtime.cpp
  runtime/bytecode.cpp
  runtime/call-site-records.cpp
  runtime/core-host-functions.cpp
  runtime/duration-ms.cpp
  runtime/error-code.cpp
  runtime/execution-context.cpp
  runtime/fiber-scheduler.cpp
  runtime/host-actions/shapers/changed.cpp
  runtime/host-actions/shapers/cooldown.cpp
  runtime/host-actions/shapers/count.cpp
  runtime/host-actions/shapers/duration.cpp
  runtime/host-actions/shapers/invert.cpp
  runtime/host-actions/shapers/latch.cpp
  runtime/host-actions/shapers/linger.cpp
  runtime/host-actions/shapers/mapped.cpp
  runtime/host-actions/shapers/nth.cpp
  runtime/host-actions/shapers/once.cpp
  runtime/host-actions/shapers/ramp.cpp
  runtime/host-actions/shapers/smoothed.cpp
  runtime/host-actions/shapers/sustained.cpp
  runtime/host-actions/shapers/threshold.cpp
  runtime/host-actions/shapers/toggle.cpp
  runtime/load-error.cpp
  runtime/managed-heap.cpp
  runtime/vm.cpp
)

# The single-precision numeric pin reproduces the TypeScript reference's
# per-operation rounding. Fused multiply-add would collapse `a * b + c` into a
# single rounding and diverge, so these units forbid FP contraction. A runtime
# guard (binary32::multiplyAddRoundsTwice) fails the test suite if the flag is
# dropped.
set_source_files_properties(
  runtime/binary32-format.cpp
  runtime/binary32-parse.cpp
  runtime/binary32-transcendental.cpp
  runtime/duration-ms.cpp
  runtime/host-actions/shapers/changed.cpp
  runtime/host-actions/shapers/cooldown.cpp
  runtime/host-actions/shapers/count.cpp
  runtime/host-actions/shapers/duration.cpp
  runtime/host-actions/shapers/invert.cpp
  runtime/host-actions/shapers/latch.cpp
  runtime/host-actions/shapers/linger.cpp
  runtime/host-actions/shapers/mapped.cpp
  runtime/host-actions/shapers/nth.cpp
  runtime/host-actions/shapers/once.cpp
  runtime/host-actions/shapers/ramp.cpp
  runtime/host-actions/shapers/smoothed.cpp
  runtime/host-actions/shapers/sustained.cpp
  runtime/host-actions/shapers/threshold.cpp
  runtime/host-actions/shapers/toggle.cpp
  PROPERTIES COMPILE_OPTIONS "-ffp-contract=off"
)

target_include_directories(wendoo-core PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/..)

target_compile_options(wendoo-core PRIVATE
  -fno-exceptions
  -fno-rtti
  -Wall
  -Wextra
  -Werror
)
