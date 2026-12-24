#pragma once

#include <array>
#include <cstdint>

#include "core/runtime/context-field.h"
#include "core/runtime/type-registry.h"

namespace wendoo {

/**
 * Fields core declares on the `Context` struct. A target that extends `Context`
 * adds a second row for the type. Mirrors the `Context` fields
 * `registerContextTypes` registers in
 * external/wendoo-lang/packages/core/src/runtime/context-types.ts.
 */
inline constexpr std::array<RegisteredStructField, kContextFieldCount> kContextStructFields{{
    {"time", static_cast<uint32_t>(ContextField::Time)},
    {"dt", static_cast<uint32_t>(ContextField::Dt)},
    {"tick", static_cast<uint32_t>(ContextField::Tick)},
    {"brain", static_cast<uint32_t>(ContextField::Brain)},
    {"engine", static_cast<uint32_t>(ContextField::Engine)},
    {"rule", static_cast<uint32_t>(ContextField::Rule)},
}};

} // namespace wendoo
