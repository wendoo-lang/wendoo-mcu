import type { BrainDiagnosticEntry } from "@wendoo/bridge-app";
import { ConsoleOutputList } from "./ConsoleOutputList";

interface BrainDiagnosticsListProps {
  /** The diagnostics to list, one row each. */
  diagnostics: readonly BrainDiagnosticEntry[];
}

/** The problems of a brain: one console-style row each, of which about five single-line rows show at a time. */
export function BrainDiagnosticsList({ diagnostics }: BrainDiagnosticsListProps) {
  return (
    <ConsoleOutputList
      testId="brain-diagnostics"
      rowTestId="brain-diagnostic-row"
      maxVisibleRows={5}
      rows={diagnostics.map((diagnostic) => ({ location: diagnostic.location, message: diagnostic.message }))}
    />
  );
}

interface BrainRuntimeFaultsListProps {
  /** The buffered runtime faults to list, one row each. */
  faults: readonly BrainDiagnosticEntry[];
}

/** The buffered runtime faults of a brain, listed as {@link BrainDiagnosticsList} lists its problems. */
export function BrainRuntimeFaultsList({ faults }: BrainRuntimeFaultsListProps) {
  return (
    <ConsoleOutputList
      testId="brain-runtime-faults"
      rowTestId="brain-runtime-fault-row"
      maxVisibleRows={5}
      rows={faults.map((fault) => ({ location: fault.location, message: fault.message }))}
    />
  );
}
