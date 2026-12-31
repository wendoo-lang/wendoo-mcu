import { parseExtensionReference } from "@wendoo/app-host";
import type { ExtensionTransactionToasts, LibraryUninstallImpact } from "@wendoo/bridge-app";
import { presentExtensionTransaction, runGuardedLibraryUninstall } from "@wendoo/bridge-app";
import type { ExtensionUpdateOffer } from "@wendoo/ui";
import { ExtensionBrowserDialog, toast } from "@wendoo/ui";
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import { collectMicrobitLibraryUninstallImpact } from "@/services/library-uninstall-guard";
import { microbitEmbeddedExtensions } from "@/services/microbit-embedded-extensions";
import {
  buildMicrobitCatalogOffers,
  buildMicrobitExtensionEntries,
  checkMicrobitExtensionUpdates,
  installMicrobitExtension,
  installMicrobitReference,
  microbitCatalogCoordinateOrder,
  microbitLibraryDisplayName,
  uninstallMicrobitExtension,
} from "@/services/microbit-extension-browser";
import { ConfirmDialog } from "../ConfirmDialog";
import { UninstallImpactMessage } from "../UninstallImpactMessage";

/** An uninstall waiting on the in-use confirmation dialog. */
interface PendingUninstall {
  /** The library's display name; titles the dialog. */
  name: string;
  /** The computed in-use impact the dialog lists. */
  impact: LibraryUninstallImpact;
  /** Resolves the confirmation: true removes anyway, false cancels. */
  resolve: (confirmed: boolean) => void;
}

function failedToast(prefix: string): ExtensionTransactionToasts["failed"] {
  return ({ code, message }) => {
    toast.error(`${prefix} ${code !== undefined ? `${code}: ` : ""}${message}`);
  };
}

const installToasts: ExtensionTransactionToasts = {
  failed: failedToast("Could not install library."),
  confirmed: (name) => toast.success(`Installed ${name}`),
};

const uninstallToasts: ExtensionTransactionToasts = {
  failed: failedToast("Could not remove library."),
  confirmed: (name) => toast.success(`Removed ${name}`),
};

const refreshToasts: ExtensionTransactionToasts = {
  failed: failedToast("Could not load libraries."),
  confirmed: () => undefined,
};

interface LibrariesDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
}

/**
 * The libraries of the open project: browse, install, update, retry, and remove
 * with a question first where the project uses the library.
 */
export function LibrariesDialog({ isOpen, onOpenChange }: LibrariesDialogProps) {
  const store = useMicrobitSimEnvironment();
  const getExtensions = useCallback(() => store.activeProjectManifest?.extensions, [store]);
  const extensions = useSyncExternalStore(store.subscribeToActiveProject, getExtensions);
  const [pendingUninstall, setPendingUninstall] = useState<PendingUninstall | null>(null);

  const catalogOffers = useMemo(() => buildMicrobitCatalogOffers(extensions, microbitEmbeddedExtensions), [extensions]);

  const extensionEntries = useMemo(
    () =>
      buildMicrobitExtensionEntries(
        extensions,
        microbitEmbeddedExtensions,
        store.host.installedExtensionContent,
        store.host.extensionFetchFailures
      ),
    [extensions, store]
  );

  const handleInstallExtension = async (coordinate: string) => {
    const result = await installMicrobitExtension(
      store.host,
      store.activeProjectManifest?.extensions,
      coordinate,
      microbitEmbeddedExtensions
    );
    if (!result.action.ok) {
      toast.error(`Could not install library (${result.action.code})`);
      return;
    }
    presentExtensionTransaction({
      report: result.report,
      flavor: "install",
      libraryName: microbitLibraryDisplayName(store.host.installedLibraries, coordinate),
      toasts: installToasts,
    });
  };

  const handleInstallExtensionReference = async (input: string) => {
    const result = await installMicrobitReference(
      store.host,
      store.activeProjectManifest?.extensions,
      microbitEmbeddedExtensions,
      input
    );
    if (!result.ok) {
      toast.error(`Could not add library. ${result.code}: ${result.message}`);
      return;
    }
    if (!result.action.ok) {
      toast.error(`Could not add library (${result.action.code})`);
      return;
    }
    const parsed = parseExtensionReference(result.reference);
    const coordinate =
      parsed === undefined
        ? result.reference
        : parsed.transport === "gh"
          ? `${parsed.owner}/${parsed.repo}`
          : parsed.coordinate;
    presentExtensionTransaction({
      report: result.report,
      flavor: "install",
      libraryName: microbitLibraryDisplayName(store.host.installedLibraries, coordinate),
      toasts: installToasts,
    });
  };

  const handleUninstallExtension = async (coordinate: string) => {
    const extensionsMap = store.activeProjectManifest?.extensions;
    const name = microbitLibraryDisplayName(store.host.installedLibraries, coordinate);
    const impact = collectMicrobitLibraryUninstallImpact(
      store.host,
      extensionsMap,
      coordinate,
      microbitEmbeddedExtensions,
      store.host.installedExtensionContent
    );
    await runGuardedLibraryUninstall({
      impact,
      confirmRemoval: () =>
        new Promise<boolean>((resolve) => {
          setPendingUninstall({ name, impact, resolve });
        }),
      uninstall: async () => {
        const result = await uninstallMicrobitExtension(
          store.host,
          extensionsMap,
          coordinate,
          microbitEmbeddedExtensions,
          store.host.installedExtensionContent
        );
        if (!result.action.ok) {
          toast.error(`Could not remove library (${result.action.code})`);
          return;
        }
        presentExtensionTransaction({
          report: result.report,
          flavor: "uninstall",
          libraryName: name,
          toasts: uninstallToasts,
        });
      },
    });
  };

  const handleApplyUpdates = async (updates: readonly ExtensionUpdateOffer[]) => {
    const report = await store.host.applyExtensionUpdates(updates);
    presentExtensionTransaction({ report, flavor: "refresh", toasts: refreshToasts });
    return report.committed;
  };

  const handleRetryExtension = async () => {
    presentExtensionTransaction({
      report: await store.host.updateProjectExtensions(store.activeProjectManifest?.extensions ?? {}),
      flavor: "refresh",
      toasts: refreshToasts,
    });
  };

  return (
    <>
      {pendingUninstall !== null && (
        <ConfirmDialog
          title={pendingUninstall.name}
          message={<UninstallImpactMessage impact={pendingUninstall.impact} />}
          confirmLabel="Remove anyway"
          destructive
          onConfirm={async () => pendingUninstall.resolve(true)}
          onClose={() => {
            pendingUninstall.resolve(false);
            setPendingUninstall(null);
          }}
        />
      )}
      <ExtensionBrowserDialog
        open={isOpen}
        onOpenChange={onOpenChange}
        entries={extensionEntries}
        onInstall={handleInstallExtension}
        onUninstall={handleUninstallExtension}
        onCheckUpdates={(coordinates) => checkMicrobitExtensionUpdates(store.host, coordinates)}
        onApplyUpdates={handleApplyUpdates}
        onRetry={handleRetryExtension}
        onOpenRepo={(url) => window.open(url, "_blank", "noopener")}
        onInstallReference={handleInstallExtensionReference}
        catalogOffers={catalogOffers}
        catalogCoordinates={microbitCatalogCoordinateOrder}
      />
    </>
  );
}
