import { type ExecutionContext, isCurrentRuleNew } from "@wendoo/core/app";

/** An output one operation at a time holds by a lease: the display or the speaker. */
export interface LeasedOutput {
  /** Releases the held lease at once; a no-op when none is held. */
  preempt(): void;
}

/**
 * Releases the lease held on `output` when the operation being dispatched takes
 * the output over: it asks for that with `immediately`, or the calling rule is
 * new in this think. Call it before requesting the operation of the output,
 * which drops a request made while the lease is held.
 *
 * @param ctx - Execution context of the dispatch.
 * @param output - The output the operation is about to use.
 * @param immediately - Whether the call carries `immediately`.
 */
export function takeOverLease(ctx: ExecutionContext, output: LeasedOutput, immediately: boolean): void {
  if (immediately || isCurrentRuleNew(ctx)) {
    output.preempt();
  }
}
