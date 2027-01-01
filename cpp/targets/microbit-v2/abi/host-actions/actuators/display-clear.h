#pragma once

#include "codal/device-port.h"
#include "core/platform/span.h"
#include "core/runtime/execution-context.h"
#include "core/runtime/value.h"

namespace wendoo
{

/**
 * Host actuator body: blank the 5x5 display. From a rule that is new in this
 * think it cancels a held display lease; from any other rule it does nothing
 * while one is held. Takes no arguments. `hostData` is the bound
 * {@link DevicePorts}. Mirrors wodal `actions/display-clear.ts`.
 */
inline Value execDisplayClearAction(void *hostData, ExecutionContext &ctx, Span<const Value> args)
{
    static_cast<void>(args);
    DevicePorts &ports = *static_cast<DevicePorts *>(hostData);
    if (ctx.isCurrentRuleNew() || !ports.display->isBusy())
    {
        ports.display->clear();
    }
    return kVoidValue;
}

} // namespace wendoo
