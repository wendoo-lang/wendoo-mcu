import type { BrainDiagnosticEntry } from "@wendoo/bridge-app";
import type { FlashDiagnostic, InstanceFiberFault } from "./simulator";

/**
 * Maps a failed flash's diagnostic into a {@link BrainDiagnosticEntry} for the
 * brain diagnostics surfaces. The WODAL build code becomes the row's location
 * prefix and the message is carried verbatim. A flash failure has no numeric
 * parse/type code, so `code` is 0.
 *
 * @param diagnostic - The flash failure to map.
 */
export function flashDiagnosticToEntry(diagnostic: FlashDiagnostic): BrainDiagnosticEntry {
  return { code: 0, location: diagnostic.code, message: diagnostic.message };
}

/** What went wrong in a brain as it ran, whichever of its micro:bits it was on. */
export interface BrainRuntimeFault {
  /** The VM's code of the error. */
  readonly code: number;
  readonly message: string;
}

/**
 * Maps a VM fiber fault into a {@link BrainRuntimeFault} of its brain. The
 * error's own message is used verbatim when present; a fault with no usable
 * message gets a synthesized message naming its code.
 *
 * @param fault - The runtime fiber fault to map.
 */
export function runtimeFaultToEntry(fault: InstanceFiberFault): BrainRuntimeFault {
  const message = fault.err.message.trim().length > 0 ? fault.err.message : `Runtime fault (code ${fault.err.code}).`;
  return { code: fault.err.code, message };
}
