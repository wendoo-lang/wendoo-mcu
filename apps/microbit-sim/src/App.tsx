import { DocsSidebar, DocsSidebarProvider } from "@wendoo/docs";
import { Toaster } from "@wendoo/ui";
import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import {
  createMicrobitTileVisualResolver,
  microbitDataTypeIcons,
  microbitDataTypeNames,
  microbitLiteralTypes,
} from "./brain/editor-config";
import { useResolutionWarningsToast } from "./components/ResolutionWarningsToast";
import { useMicrobitSimEnvironment } from "./contexts/microbit-sim-environment";
import { createDocsTileCatalog, createMicrobitDocsRegistry } from "./docs/docs-registry";
import { HomeView } from "./HomeView";
import { useProjectActions } from "./hooks/use-project-actions";
import { useProjectNotices } from "./hooks/use-project-notices";
import { ProjectView } from "./ProjectView";

/** The app: the home screen or the open project, with the documentation panel and the toasts over both. */
export function App() {
  const store = useMicrobitSimEnvironment();
  const chrome = store.chrome;
  useResolutionWarningsToast();
  useProjectNotices();
  const projectActions = useProjectActions();
  const view = useSyncExternalStore(store.subscribeToView, store.getView);
  const arrivalRef = useRef<HTMLHeadingElement>(null);
  const shownViewRef = useRef(view);
  useEffect(() => {
    if (shownViewRef.current === view) {
      return;
    }
    shownViewRef.current = view;
    arrivalRef.current?.focus();
  }, [view]);
  // Rebuild the registry when user tiles install so their doc entries stay current,
  // and the visual resolver when the VFS revision advances so tile icons re-resolve.
  const docRevision = useSyncExternalStore(store.subscribeToDocRevision, store.getDocRevisionSnapshot);
  const vfsRevision = useSyncExternalStore(store.subscribeToVfsRevision, store.getVfsRevisionSnapshot);
  const docsRegistry = useMemo(() => {
    void docRevision;
    return createMicrobitDocsRegistry(store.env, store.host.lastUserTileMetadata);
  }, [docRevision, store]);
  const docsLibraries = useMemo(() => {
    void docRevision;
    return store.host.installedLibraries;
  }, [docRevision, store]);
  const docsTileCatalog = useMemo(() => createDocsTileCatalog(store.env), [store]);
  const docsResolveTileVisual = useMemo(() => {
    void vfsRevision;
    return createMicrobitTileVisualResolver((url) => store.resolveVfsAssetUrl(url));
  }, [store, vfsRevision]);
  return (
    <DocsSidebarProvider
      registry={docsRegistry}
      tileCatalog={docsTileCatalog}
      brainServices={store.env.brainServices}
      libraries={docsLibraries}
      dataTypeNames={microbitDataTypeNames}
      dataTypeIcons={microbitDataTypeIcons}
      customLiteralTypes={microbitLiteralTypes}
      showDocsPageLinks={chrome.showDocsPageLinks}
      printTransport={store.printTransport}
      resolveTileVisual={docsResolveTileVisual}
    >
      {view === "home" ? (
        <HomeView projectActions={projectActions} arrivalRef={arrivalRef} />
      ) : (
        <ProjectView projectActions={projectActions} arrivalRef={arrivalRef} />
      )}
      {/* Docs sidebar -- fixed overlay, sibling to the main layout */}
      <DocsSidebar />
      <Toaster />
    </DocsSidebarProvider>
  );
}
