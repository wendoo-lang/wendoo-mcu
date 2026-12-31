import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@wendoo/ui";
import { MoreHorizontal, Plus, Usb } from "lucide-react";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import type { BrainDeploy } from "@/services/brain-deploy";
import { microbitFlasher } from "@/services/microbit-flasher";
import {
  BrainDiagnosticsList,
  BrainErrorBadge,
  BrainRuntimeFaultBadge,
  BrainRuntimeFaultsList,
  toggledBrainId,
} from "./BrainDiagnostics";
import { ConfirmDialog } from "./ConfirmDialog";
import { kIconTriggerClasses } from "./icon-trigger";
import { NameInputDialog } from "./NameInputDialog";

type BrainDialog =
  | { kind: "add" }
  | { kind: "rename"; id: string; name: string }
  | { kind: "remove"; id: string; name: string }
  | null;

interface BrainListProps {
  deploy: BrainDeploy;
  /** Asked for a brain's rules, those of one just added among them. */
  onEditBrain: (brainId: string) => void;
  /** Have the person choose a file, and add the brain it holds. */
  onImportBrain: () => void;
}

/** User-managed brain list: add, rename, remove, and deploy brains. Its heading takes the keyboard as it comes. */
export function BrainList({ deploy, onEditBrain, onImportBrain }: BrainListProps) {
  const store = useMicrobitSimEnvironment();
  const brains = useSyncExternalStore(store.subscribeToBrains, store.getBrains);
  const paired = useSyncExternalStore(microbitFlasher.subscribe, microbitFlasher.isPaired);
  const [dialog, setDialog] = useState<BrainDialog>(null);
  const writingBrainId = useSyncExternalStore(deploy.subscribe, deploy.getWritingBrainId);
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => headingRef.current?.focus(), []);
  const [expandedDiagnostics, setExpandedDiagnostics] = useState<ReadonlySet<string>>(new Set());
  useSyncExternalStore(store.subscribeToBrainDiagnostics, store.getBrainDiagnosticsRevision);
  // Flash-state changes (a failed build/link/load) light the compile badge; runtime faults
  // populate the panel's distinct fault section. Both re-render the list.
  useSyncExternalStore(store.simulator.subscribeToInstances, store.simulator.getInstances);
  useSyncExternalStore(store.subscribeToRuntimeFaults, store.getRuntimeFaultsRevision);

  function toggleDiagnostics(brainId: string) {
    setExpandedDiagnostics((previous) => toggledBrainId(previous, brainId));
  }

  const headingId = useId();
  // Set when one of the project's stored records -- the saved brains or the
  // installed-library snapshots -- could not be read. The list is then empty
  // because the store could not serve the project, and every brain write
  // refuses, so the add and import controls are withheld.
  const projectRecordFailure = store.host.projectRecordFailure;

  return (
    <section aria-labelledby={headingId} className="max-w-md">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 ref={headingRef} id={headingId} tabIndex={-1} className="text-base font-bold outline-none">
          Brains
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          {deploy.route === "usb" &&
            (paired ? (
              <span className="text-xs text-muted-foreground" data-testid="microbit-connected">
                micro:bit connected
              </span>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-testid="connect-microbit-button"
                onClick={() => void deploy.connect()}
              >
                <Usb className="rotate-45" />
                Connect micro:bit
              </Button>
            ))}
          <Button
            type="button"
            size="sm"
            data-testid="add-brain-button"
            disabled={projectRecordFailure !== undefined}
            onClick={() => setDialog({ kind: "add" })}
          >
            <Plus />
            Add brain
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                data-testid="brain-list-actions"
                className={kIconTriggerClasses}
                aria-label="More brain actions"
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                data-testid="brain-import"
                disabled={projectRecordFailure !== undefined}
                onClick={onImportBrain}
              >
                Import .brain
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {projectRecordFailure ? (
        <div
          role="alert"
          data-testid="brain-record-failure"
          className="mt-3 space-y-1 rounded-lg border border-destructive/40 bg-panel p-3"
        >
          <p className="text-sm font-medium text-destructive">
            Your saved project data could not be read, so your brains are hidden and cannot be changed. Reload the page
            to try again.
          </p>
          <p className="font-mono text-xs wrap-break-word text-muted-foreground">
            {projectRecordFailure.code}: {projectRecordFailure.message}
          </p>
        </div>
      ) : brains.length === 0 ? (
        <div className="mt-3 rounded-lg border border-dashed border-border p-6 text-center">
          <p className="text-sm text-muted-foreground">
            Brains are programs for your micro:bits. Create one to get started.
          </p>
          <Button type="button" size="sm" className="mt-3" onClick={() => setDialog({ kind: "add" })}>
            <Plus />
            Add brain
          </Button>
        </div>
      ) : (
        <div className="mt-3 overflow-hidden rounded-lg border">
          <ul className="divide-y divide-border">
            {brains.map((brain) => {
              const diagnostics = store.getBrainDiagnostics(brain.id);
              const runtimeFaults = store.getBrainRuntimeFaults(brain.id);
              const diagnosticsExpanded =
                expandedDiagnostics.has(brain.id) && (diagnostics.length > 0 || runtimeFaults.length > 0);
              return (
                <li key={brain.id} data-testid="brain-item" data-brain-name={brain.name} className="flex flex-col">
                  <div className="flex items-center justify-between gap-3 px-3 py-2 transition-colors hover:bg-muted/50">
                    <button
                      type="button"
                      aria-label={`Edit ${brain.name}`}
                      className="min-w-0 flex-1 wrap-break-word text-left text-sm hover:underline"
                      onClick={() => onEditBrain(brain.id)}
                    >
                      {brain.name}
                    </button>
                    <div className="flex items-center gap-1">
                      {diagnostics.length > 0 && (
                        <BrainErrorBadge
                          count={diagnostics.length}
                          expanded={diagnosticsExpanded}
                          onToggle={() => toggleDiagnostics(brain.id)}
                          brainName={brain.name}
                        />
                      )}
                      {runtimeFaults.length > 0 && (
                        <BrainRuntimeFaultBadge
                          count={runtimeFaults.length}
                          expanded={diagnosticsExpanded}
                          onToggle={() => toggleDiagnostics(brain.id)}
                          brainName={brain.name}
                        />
                      )}
                      <button
                        type="button"
                        data-testid="brain-edit"
                        data-brain-name={brain.name}
                        aria-label={`Edit ${brain.name}`}
                        className="rounded px-2 py-1 text-xs font-medium text-foreground hover:bg-muted"
                        onClick={() => onEditBrain(brain.id)}
                      >
                        Edit
                      </button>
                      {(deploy.route === "drive" || (deploy.route === "usb" && paired)) && (
                        <button
                          type="button"
                          data-testid="brain-flash"
                          data-brain-name={brain.name}
                          aria-label={`Flash ${brain.name} to the micro:bit`}
                          aria-busy={writingBrainId === brain.id}
                          disabled={writingBrainId !== undefined}
                          className="rounded px-2 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
                          onClick={() => void deploy.flash(brain.id)}
                        >
                          {writingBrainId === brain.id ? "Flashing..." : "Flash"}
                        </button>
                      )}
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            data-testid="brain-actions"
                            data-brain-name={brain.name}
                            className={kIconTriggerClasses}
                            aria-label={`More actions for ${brain.name}`}
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            data-testid="brain-rename"
                            data-brain-name={brain.name}
                            onClick={() => setDialog({ kind: "rename", id: brain.id, name: brain.name })}
                          >
                            Rename
                          </DropdownMenuItem>
                          <DropdownMenuSub>
                            <DropdownMenuSubTrigger data-testid="brain-export" data-brain-name={brain.name}>
                              Export
                            </DropdownMenuSubTrigger>
                            <DropdownMenuSubContent>
                              <DropdownMenuItem
                                data-testid="brain-download"
                                data-brain-name={brain.name}
                                onClick={() => deploy.downloadHex(brain.id)}
                              >
                                .hex
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                data-testid="brain-download-program"
                                data-brain-name={brain.name}
                                onClick={() => deploy.downloadProgram(brain.id)}
                              >
                                .mcprogram
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                data-testid="brain-download-source"
                                data-brain-name={brain.name}
                                onClick={() => void deploy.downloadSource(brain.id)}
                              >
                                .brain
                              </DropdownMenuItem>
                            </DropdownMenuSubContent>
                          </DropdownMenuSub>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            data-testid="brain-remove"
                            data-brain-name={brain.name}
                            className="text-destructive focus:text-destructive data-highlighted:text-destructive"
                            onClick={() => setDialog({ kind: "remove", id: brain.id, name: brain.name })}
                          >
                            Remove
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                  {diagnosticsExpanded && (
                    <>
                      {diagnostics.length > 0 && <BrainDiagnosticsList diagnostics={diagnostics} />}
                      {runtimeFaults.length > 0 && <BrainRuntimeFaultsList faults={runtimeFaults} />}
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {dialog?.kind === "add" && (
        <NameInputDialog
          title="Add brain"
          submitLabel="Add"
          onSubmit={async (name) => onEditBrain(await store.addBrain(name))}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "rename" && (
        <NameInputDialog
          title="Rename brain"
          submitLabel="Rename"
          initialValue={dialog.name}
          onSubmit={(name) => store.renameBrain(dialog.id, name)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "remove" && (
        <ConfirmDialog
          title="Delete brain"
          message={`Delete "${dialog.name}" and its micro:bits? This cannot be undone.`}
          confirmLabel="Delete"
          destructive
          onConfirm={() => store.removeBrain(dialog.id)}
          onClose={() => setDialog(null)}
        />
      )}
    </section>
  );
}
