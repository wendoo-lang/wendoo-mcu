#pragma once

#include "core/runtime/execution-context.h"

namespace wendoo
{

/**
 * Releases the lease held on `port` when the operation being dispatched takes
 * the output over: it asks for that with `immediately`, or the calling rule is
 * new in this think. Call it before requesting the operation of the port, which
 * drops a request made while the lease is held. `LeasedPort` is a port with a
 * `preempt()`. Mirrors `takeOverLease` in
 * packages/wodal/src/targets/microbit-v2/wendoo/output-lease.ts.
 */
template <typename LeasedPort>
void takeOverLease(const ExecutionContext &ctx, LeasedPort &port, bool immediately)
{
    if (immediately || ctx.isCurrentRuleNew())
    {
        port.preempt();
    }
}

} // namespace wendoo
