import { useDocsSidebar } from "@wendoo/docs";
import {
  type BrainEditingState,
  BrainEditorDialog,
  BrainEditorProvider,
  type EditedBrain,
  type OpenTilePicker,
  useBrainEditorConfig,
} from "@wendoo/ui";
import { type ReactNode, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { buildMicrobitBrainEditorConfig } from "@/brain/editor-config";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import type { BrainDeploy } from "@/services/brain-deploy";
import { useBrainConsole } from "./project/BrainConsole";

/**
 * Gives the open project's tiles, libraries and documentation to the brain editor
 * and to the assistant's panel in `children`.
 */
export function ProjectBrainEditorProvider({ children }: { children: ReactNode }) {
  const store = useMicrobitSimEnvironment();
  // Rebuild the editor config when user tiles install so the palette picks up newly compiled tiles,
  // and when the VFS revision advances so tile icons re-resolve against the new asset generation.
  const docRevision = useSyncExternalStore(store.subscribeToDocRevision, store.getDocRevisionSnapshot);
  const vfsRevision = useSyncExternalStore(store.subscribeToVfsRevision, store.getVfsRevisionSnapshot);
  // Rebuild the config (and thus the isBrokenTile predicate identity) after each
  // workspace compile so broken-tile badges appear/disappear as tiles change
  // their compile status while the editor is open.
  const compileDiagnostics = useSyncExternalStore(
    store.subscribeToCompileDiagnostics,
    store.getCompileDiagnosticsSnapshot
  );
  const {
    openDocsForTile,
    isOpen: isDocsOpen,
    toggle: toggleDocs,
    close: closeDocs,
    reportEditorMode,
  } = useDocsSidebar();
  const config = useMemo(() => {
    void docRevision;
    void vfsRevision;
    void compileDiagnostics;
    return buildMicrobitBrainEditorConfig({
      env: store.env,
      resolveVfsAssetUrl: (url) => store.resolveVfsAssetUrl(url),
      projectNamespace: store.activeProjectManifest?.id,
      onTileDocs: openDocsForTile,
      docsIntegration: { isOpen: isDocsOpen, toggle: toggleDocs, close: closeDocs, reportMode: reportEditorMode },
      libraries: store.host.installedLibraries,
      printTransport: store.printTransport,
      isBrokenTile: (tile) => store.host.getTileCompileDiagnostics(tile.action.key) !== undefined,
    });
  }, [
    store,
    docRevision,
    vfsRevision,
    compileDiagnostics,
    openDocsForTile,
    isDocsOpen,
    toggleDocs,
    closeDocs,
    reportEditorMode,
  ]);
  return <BrainEditorProvider config={config}>{children}</BrainEditorProvider>;
}

interface BrainEditorProps {
  brainId: string;
  /** What exports the brain as the files its menu offers beside the editor's own. */
  deploy: BrainDeploy;
  /** The element of the page that the editor covers. */
  area: HTMLElement;
  /** Whether something of the view stands over the editor, which is then out of reach, its tile picker closed. */
  isCovered: boolean;
  /** Whether the keyboard stays where it is as the editor opens. */
  leavesKeyboard: boolean;
  /** Called with the brain being edited as the editor shows it, and with undefined as the editor goes. */
  onEditedBrain: (editedBrain: EditedBrain | undefined) => void;
  /** Called with the tile picker as it opens, and with undefined as it closes. */
  onTilePicker: (picker: OpenTilePicker | undefined) => void;
}

/** What stands over a covered editor. Escape leaves it where it is. */
const kCover = { isModal: true, onClose: () => {} } as const;

/** The zoom the editor first opens at, 1 being the rules' own size. A finger needs that size. */
function openingZoom(): number {
  return window.matchMedia("(pointer: coarse)").matches ? 1 : 0.9;
}

/**
 * A brain of the open project in the brain editor, which stands in `area` for as
 * long as this is mounted, its edits going live as they are made. It opens in the
 * brain's one editing state. As it goes, or turns to another brain, it ends
 * whatever the assistant is still doing and sends what waits live. The console
 * stands under the rules where the project has one. Render it in a
 * {@link ProjectBrainEditorProvider}.
 */
export function BrainEditor({
  brainId,
  deploy,
  area,
  isCovered,
  leavesKeyboard,
  onEditedBrain,
  onTilePicker,
}: BrainEditorProps) {
  const store = useMicrobitSimEnvironment();
  const { assistant } = store;
  const [editingState, setEditingState] = useState<BrainEditingState | undefined>();
  const brainConsole = useBrainConsole(brainId);
  const brokenTileAction = brainConsole?.brokenTileAction;
  const projectConfig = useBrainEditorConfig();
  const config = useMemo(() => ({ ...projectConfig, brokenTileAction }), [projectConfig, brokenTileAction]);
  const [zoom, setZoom] = useState(() => store.brainEditorZoom ?? openingZoom());

  useEffect(() => {
    store.brainEditorZoom = zoom;
  }, [zoom, store]);

  useEffect(() => {
    setEditingState(store.brainEdits.open(brainId));
    return () => {
      assistant.stopAll();
      store.brainEdits.close();
    };
  }, [store, assistant, brainId]);

  return (
    editingState && (
      <BrainEditorProvider config={config}>
        <BrainEditorDialog
          continuous
          hideFooter
          neverCloses
          isOpen
          onOpenChange={() => {}}
          area={area}
          surfaceOver={isCovered ? kCover : undefined}
          leavesKeyboard={leavesKeyboard}
          editingState={editingState}
          zoom={{ value: zoom, onChange: setZoom }}
          panelUnderRules={brainConsole?.panel}
          onEditedBrain={onEditedBrain}
          onTilePicker={onTilePicker}
          brainExports={[
            { label: "Export .hex", run: () => deploy.downloadHex(brainId) },
            { label: "Export .mcprogram", run: () => deploy.downloadProgram(brainId) },
          ]}
        />
      </BrainEditorProvider>
    )
  );
}
