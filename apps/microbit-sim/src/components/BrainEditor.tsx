import {
  AssistantGlyph,
  brainKeyOf,
  isPanelOpen,
  isPanelOpenByDefault,
  panelAtBrainChange,
  panelAtEditorOpening,
  panelSetByPerson,
} from "@wendoo/assistant-panel";
import type { BrainDef } from "@wendoo/core/app";
import { useDocsSidebar } from "@wendoo/docs";
import { BrainEditorDialog, BrainEditorProvider } from "@wendoo/ui";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { buildMicrobitBrainEditorConfig } from "@/brain/editor-config";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import { AssistantSidePanel } from "./AssistantSidePanel";

interface BrainEditorProps {
  brainId: string;
  onClose: () => void;
}

/** Name to present the brain by while the editor stands no working copy of it. */
const kUnopenedBrainName = "Brain";

/** What the assistant's region is called in the editor. */
const kAssistantLabel = "Assistant";

/** The zoom the editor first opens at, 1 being the rules' own size. A finger needs that size. */
function openingZoom(): number {
  return window.matchMedia("(pointer: coarse)").matches ? 1 : 0.8;
}

/** Loads a brain and edits it in the Brain Editor, saving the result on submit. */
export function BrainEditor({ brainId, onClose }: BrainEditorProps) {
  const store = useMicrobitSimEnvironment();
  const { assistant, assistantWorkspaces } = store;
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
  const [srcBrainDef, setSrcBrainDef] = useState<BrainDef | undefined>(undefined);
  const [isOpen, setIsOpen] = useState(false);
  const projectId = store.activeProjectManifest?.id;
  const brainKey = projectId && brainKeyOf(projectId, brainId);
  const [panelStanding, setPanelStanding] = useState(() =>
    panelAtEditorOpening(store.assistantPanelStanding, assistant.providers.getState().inUse !== undefined)
  );
  const isAssistantOpen = isPanelOpen(panelStanding, brainKey);
  const isAssistantOpenByDefault = isPanelOpenByDefault(panelStanding, brainKey);
  const { opensByPerson: assistantOpensByPerson, opensByTouch: assistantOpensByTouch } = panelStanding;

  useEffect(() => {
    store.assistantPanelStanding = panelStanding;
  }, [panelStanding, store]);

  useEffect(() => {
    void brainKey;
    setPanelStanding(panelAtBrainChange);
  }, [brainKey]);

  const [zoom, setZoom] = useState(() => store.brainEditorZoom ?? openingZoom());
  const [panelShare, setPanelShare] = useState(store.brainEditorPanelShare);

  useEffect(() => {
    store.brainEditorZoom = zoom;
    store.brainEditorPanelShare = panelShare;
  }, [zoom, panelShare, store]);

  const setAssistantOpen = useCallback(
    (isOpen: boolean, isByTouch: boolean) =>
      setPanelStanding((standing) => panelSetByPerson(standing, brainKey, isOpen, isByTouch)),
    [brainKey]
  );
  const entityName = srcBrainDef?.name() ?? kUnopenedBrainName;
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
      sidePanel: {
        isOpen: isAssistantOpen,
        isOpenByDefault: isAssistantOpenByDefault,
        setOpen: setAssistantOpen,
        label: kAssistantLabel,
        icon: <AssistantGlyph />,
        content: (
          <AssistantSidePanel
            fallbackName={entityName}
            workspaces={assistantWorkspaces}
            assistant={assistant}
            opensByPerson={assistantOpensByPerson}
            opensByTouch={assistantOpensByTouch}
          />
        ),
      },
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
    isAssistantOpen,
    isAssistantOpenByDefault,
    setAssistantOpen,
    assistantOpensByPerson,
    assistantOpensByTouch,
    entityName,
    assistant,
    assistantWorkspaces,
  ]);

  useEffect(() => {
    let active = true;
    void store.getBrain(brainId).then((brainDef) => {
      if (active) {
        setSrcBrainDef(brainDef);
        setIsOpen(true);
      }
    });
    return () => {
      active = false;
    };
  }, [store, brainId]);

  // Closing the editor, however it is closed, ends whatever the assistant is still doing.
  useEffect(() => {
    if (!isOpen) return;
    return () => assistant.stopAll();
  }, [isOpen, assistant]);

  return (
    <BrainEditorProvider config={config}>
      <BrainEditorDialog
        isOpen={isOpen}
        onOpenChange={(open) => {
          setIsOpen(open);
          if (!open) {
            onClose();
          }
        }}
        srcBrainDef={srcBrainDef}
        zoom={{ value: zoom, onChange: setZoom }}
        panelShare={{ value: panelShare, onChange: setPanelShare }}
        onSubmit={(newBrainDef) => {
          assistant.stopAll();
          void store.saveBrain(brainId, newBrainDef);
          onClose();
        }}
      />
    </BrainEditorProvider>
  );
}
