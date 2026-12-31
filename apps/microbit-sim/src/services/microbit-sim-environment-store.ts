import {
  createIdbProjectStore,
  createJsDelivrExtensionTransport,
  createProjectFromDocument,
  createWebLocksProjectLock,
  DEFAULT_PROJECT_NAME,
  freeProjectName,
  type ImportResult,
  importProjectDocument,
  nextProjectName,
  type ProjectChangeReason,
  type ProjectFileSystem,
  ProjectManager,
  type ProjectManifest,
  readProjectDocument,
  WENDOO_JSON_PATH,
} from "@wendoo/app-host";
import type { Assistant, EditedBrainWorkspaces } from "@wendoo/assistant-panel";
import {
  createAssistant,
  createBrowserProviderStorage,
  createEditedBrainWorkspaces,
  createPersonActivity,
} from "@wendoo/assistant-panel";
import {
  type AppBridgeState,
  AppEnvironmentHost,
  type BrainDiagnosticEntry,
  type BridgeSessionErrorCode,
  collectBrainErrorDiagnostics,
  collectBrainTileCompileDiagnostics,
  createFolderCompileDiagnosticsPublisher,
  createVfsAssetUrlProvider,
  type ExtensionResolutionWarning,
  type FolderHostSession,
  type UserTileApplyResult,
  type VfsAssetUrlProvider,
  type WorkspaceCompileDiagnostic,
} from "@wendoo/bridge-app";
import {
  BrainDef,
  coreModule,
  createEntropySeededRng,
  createWendooEnvironment,
  type IBrainDef,
  logger,
  type WendooEnvironment,
} from "@wendoo/core/app";
import { RenameBrainCommand } from "@wendoo/core/brain/model";
import { createDefaultLocalizer } from "@wendoo/core/localization";
import { createProfileNumerics } from "@wendoo/core/runtime";
import { isCompilerControlledPath, type Mount } from "@wendoo/ts-compiler";
import type { PrintTransport } from "@wendoo/ui";
import type { LiveBrainEdits } from "@wendoo/ui/brain-editor/live-brain-edits";
import {
  createWodalSharedModule,
  getWodalDeviceProfile,
  type WodalBuildInput,
  type WodalDeviceProfile,
  WodalDeviceProfileId,
} from "@wendoo/wodal";
import { AccelerometerGesture } from "@wendoo/wodal/targets/microbit-v2";
import { microBitV2TargetFacts } from "@wendoo/wodal/targets/microbit-v2/target-facts";
import { name as appName } from "../../package.json";
import { type AppSettings, loadAppSettings, normalizeAppSettings, persistAppSettings } from "./app-settings";
import { assistantProviders } from "./assistant-providers";
import { clearBindingToken, loadBindingToken, saveBindingToken } from "./binding-token-persistence";
import { BoardControlsByBrain } from "./board-controls";
import { type BrainRuntimeFault, flashDiagnosticToEntry, runtimeFaultToEntry } from "./brain-diagnostic-entries";
import { CARD_BOARDS_KEY, type CardBoards, cardBoardsOf, darkCardBoards, parseCardBoards } from "./card-boards";
import { type AppChrome, appChromeForMode, connectMicrobitFolderSession, isFolderHostMode } from "./folder-host-mode";
import { microbitLibraryOfferToasts } from "./library-offer-toasts";
import { createLiveBrainEdits } from "./live-brain-edits";
import { microbitDefaultExtensions, microbitEmbeddedExtensions } from "./microbit-embedded-extensions";
import {
  addMicrobitLibrary,
  buildMicrobitLibraryShelf,
  microbitApprovedCatalogEntry,
  microbitFeaturedNamespaces,
  microbitLibraryCatalogMoves,
} from "./microbit-extension-browser";
import {
  BRAIN_LIST_KEY,
  buildMicrobitSimExportDocument,
  type MicrobitSimAppChunk,
  parseBrainList,
  translateMicrobitSimAppChunk,
} from "./project-io";
import { colorOfAddedMicrobit, completeBrainList, microbitColorsOf } from "./project-microbits";
import { holdsTypeScript } from "./project-typescript";
import type { ShippedExample } from "./shipped-examples";
import { type InstanceFiberFault, MicrobitSimulator, type SimulatorInstance } from "./simulator";
import { SpeakerAudio } from "./speaker-audio";
import { starterDocument } from "./starter-project";
import { UserCodeReflasher } from "./user-code-reflasher";

/**
 * Platform content mounts for microbit-sim, applied at the workspace root.
 * Empty until a platform mount is needed; the layer ambient `.d.ts` are
 * carried by the resolved layer extensions as their own extension content.
 */
const microbitMounts: readonly Mount[] = [];

/** Volume name a micro:bit in mass-storage mode mounts as. */
const MICROBIT_VOLUME_NAME = "MICROBIT";

const NO_FAULTS: readonly BrainRuntimeFault[] = [];

/** A brain's id and current display name, read from its definition, for the brain-list UI. */
export interface BrainRecord {
  readonly id: string;
  readonly name: string;
}

type AppSettingsListener = (settings: AppSettings, prev: AppSettings) => void;

// -- UiPreferences (per-project, non-portable) --

const UI_PREFS_KEY_PREFIX = `${appName}:project-ui:`;

/** Per-project UI preferences persisted in `localStorage`, keyed by project id. */
export interface UiPreferences {
  /** Whether the VS Code bridge is enabled for this project. */
  bridgeEnabled: boolean;
  /** Id of the micro:bit that the view of one shows, or showed last. Absent until the project has shown one. */
  shownMicrobitId?: string | undefined;
  /** Whether the project opens in the view of all micro:bits: until the person has left it in the view of one. */
  showsAllMicrobits: boolean;
}

const DEFAULT_UI_PREFS: UiPreferences = {
  bridgeEnabled: false,
  showsAllMicrobits: true,
};

/** Loads per-project UI preferences, falling back to defaults on absence or corruption. */
function loadUiPreferences(projectId: string): UiPreferences {
  try {
    const raw = localStorage.getItem(`${UI_PREFS_KEY_PREFIX}${projectId}`);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UiPreferences>;
      return {
        bridgeEnabled: parsed.bridgeEnabled === true,
        showsAllMicrobits: parsed.showsAllMicrobits !== false,
        ...(typeof parsed.shownMicrobitId === "string" ? { shownMicrobitId: parsed.shownMicrobitId } : {}),
      };
    }
  } catch {
    // corrupted data -- fall through to defaults
  }
  return { ...DEFAULT_UI_PREFS };
}

/** Persists per-project UI preferences. No-ops when storage is full or unavailable. */
function persistUiPreferences(projectId: string, prefs: UiPreferences): void {
  try {
    localStorage.setItem(`${UI_PREFS_KEY_PREFIX}${projectId}`, JSON.stringify(prefs));
  } catch {
    // storage full or unavailable
  }
}

/** Removes the UI preferences stored for a project. No-ops when storage is unavailable. */
function deleteUiPreferences(projectId: string): void {
  try {
    localStorage.removeItem(`${UI_PREFS_KEY_PREFIX}${projectId}`);
  } catch {
    // storage unavailable
  }
}

/** What the app shows: the home screen with the projects to choose from, or the open project. */
export type AppView = "home" | "project";

/** What the open project shows: one micro:bit beside its brain, or all micro:bits. */
export type MicrobitView = "one" | "all";

/**
 * How large the assistant's panel stands under the board: `folded` to its request
 * box, `open` in the room the board leaves, or `full` with a small board above it.
 */
export type AssistantSize = "folded" | "open" | "full";

/** The part of the view of one that a phone shows: the micro:bit, its brain, or the assistant. */
export type PhoneTab = "microbit" | "brain" | "assistant";

/**
 * Owns the long-lived microbit-sim app state: the caller-owned Wendoo
 * environment, the durable project lifecycle, and the user-managed brain list.
 * Outside folder host mode it may stand with no project open; its brain list
 * and fleet are then empty.
 *
 * Brains are a flat, dynamic list keyed by UUID with editable display names.
 * There is no archetype concept. React components consume the store through the
 * environment context. The store wraps {@link AppEnvironmentHost} and is
 * constructed through {@link create}.
 */
export class MicrobitSimEnvironmentStore {
  readonly host: AppEnvironmentHost;

  /** The simulated microbit fleet (instances, shared medium, tick driver). */
  readonly simulator: MicrobitSimulator;

  /** Renders each device's built-in sound emoji audibly through the Web Audio API. */
  private readonly _speakerAudio = new SpeakerAudio();

  /** The device profile this app instance runs: drives the environment module, builds, import, and export. */
  readonly activeDeviceProfile: WodalDeviceProfile;

  /** Reflashes flashed instances when a user-code recompile changes an action their brain uses. */
  private readonly _userCodeReflasher: UserCodeReflasher;

  private _brainIds: readonly string[] = [];
  private _brains: readonly BrainRecord[] = [];
  /**
   * The project {@link _brainIds} and the simulator's fleet belong to, which every write of the
   * brain list goes to. Undefined while no project is open and until the open one's list has been
   * restored.
   */
  private _brainListProjectId: string | undefined;
  private readonly _brainsListeners = new Set<() => void>();
  private readonly _activeProjectListeners = new Set<() => void>();

  /** Bounded per-brain buffer of different VM fiber faults, the latest to appear last. Keyed by brain id. */
  private readonly _runtimeFaults = new Map<string, readonly BrainRuntimeFault[]>();
  private _runtimeFaultsRevision = 0;
  private readonly _runtimeFaultsListeners = new Set<() => void>();

  /** Maximum faults retained per brain in {@link _runtimeFaults}; older faults are dropped. */
  private static readonly RUNTIME_FAULT_CAP = 20;

  private _hasTypeScript = false;

  private _appSettings: AppSettings = loadAppSettings();
  private readonly _appSettingsListeners = new Set<AppSettingsListener>();

  /**
   * The zoom of the rules in the brain editor, 1 being their own size. One for
   * every brain, held for as long as this store runs and stored nowhere.
   * Undefined until the editor is first opened.
   */
  brainEditorZoom: number | undefined;

  /** The size the person gave the assistant's panel. One for every brain and project, held for as long as this store runs and stored nowhere. */
  assistantSize: AssistantSize = "folded";

  /** What a phone shows of the view of one. Held for as long as this store runs and stored nowhere. */
  phoneTab: PhoneTab = "microbit";

  private _uiPreferences: UiPreferences = { ...DEFAULT_UI_PREFS };
  private readonly _uiPreferencesListeners = new Set<() => void>();

  private _view: AppView;
  private readonly _viewListeners = new Set<() => void>();
  private _microbitView: MicrobitView = "one";
  private _shownMicrobit: SimulatorInstance | undefined;
  private readonly _microbitViewListeners = new Set<() => void>();
  /** Settles once the project loaded last has its brain list and fleet restored. */
  private _projectRestored: Promise<void> = Promise.resolve();
  private _stopWatchingFiles: (() => void) | undefined;
  private readonly _vfsAssetUrlProvider: VfsAssetUrlProvider;
  private readonly _folderSession: FolderHostSession | undefined;
  private readonly _chrome: AppChrome;
  private readonly _printTransport: PrintTransport | undefined;

  /** The app's assistant: the person's providers, and a conversation for each brain of each project. */
  readonly assistant: Assistant;

  /** The ids of the assistant's turns whose end the person has seen. */
  readonly seenAssistantTurns = new Set<string>();

  /** The workspaces a turn's tool calls run against, following the editor's working copy. */
  readonly assistantWorkspaces: EditedBrainWorkspaces;

  /** The open project's brains as the editor edits them, by brain id. */
  readonly brainEdits: LiveBrainEdits<string>;

  /** Which controls the micro:bits of each brain of the open project have on their boards, by brain id. */
  readonly boardControls: BoardControlsByBrain;

  private constructor(
    host: AppEnvironmentHost,
    activeDeviceProfile: WodalDeviceProfile,
    folderSession: FolderHostSession | undefined
  ) {
    this.host = host;
    this.activeDeviceProfile = activeDeviceProfile;
    this._folderSession = folderSession;
    this._chrome = appChromeForMode(folderSession !== undefined);
    this._view = folderSession ? "project" : "home";
    // In folder host mode the app runs in a webview iframe whose sandbox blocks
    // window.print(); route printing to the host, which opens the document in
    // the system browser. In browser mode printing stays the default window.print().
    this._printTransport = folderSession
      ? (html) => {
          void folderSession.openExternalDocument(html);
        }
      : undefined;
    this._vfsAssetUrlProvider = createVfsAssetUrlProvider({
      getProjectFileSystem: () => (this.host.activeProjectManifest ? this.host.servedProjectFileSystem : undefined),
      getVfsRevision: () => this.host.getVfsRevisionSnapshot(),
    });
    const activity = createPersonActivity();
    this.assistantWorkspaces = createEditedBrainWorkspaces({
      environment: host.env,
      tileDocs: microBitV2TargetFacts.tileDocs(),
      activity,
      featuring: () => ({
        featured: microbitFeaturedNamespaces,
        ...(host.activeProjectManifest ? { hostNamespace: host.activeProjectManifest.id } : {}),
      }),
      libraryShelf: () => buildMicrobitLibraryShelf(host.activeProjectManifest?.extensions, microbitEmbeddedExtensions),
      installLibrary: (coordinate) =>
        addMicrobitLibrary(
          host,
          host.activeProjectManifest?.extensions,
          microbitEmbeddedExtensions,
          coordinate,
          microbitLibraryOfferToasts
        ),
    });
    this.assistant = createAssistant({
      providers: assistantProviders(folderSession !== undefined),
      storage: createBrowserProviderStorage({ appName }),
      manifest: microBitV2TargetFacts.manifest(),
      workspace: this.assistantWorkspaces.workspaceFor,
      scope: () => host.activeProjectManifest?.id,
      activity,
    });
    this.simulator = new MicrobitSimulator(host.env);
    this._userCodeReflasher = new UserCodeReflasher({
      flashedBrainIds: () => this._brainIds,
      getBrainDef: (brainId) => this.host.getCachedBrain(brainId),
      reflashBrain: (brainId) => this.reflashBrain(brainId),
    });
    this.boardControls = new BoardControlsByBrain({
      getBrainDef: (brainId) => this.host.getCachedBrain(brainId),
      brainHasErrors: (brainId) => this.brainHasErrors(brainId),
      onMotionGone: (brainId) => this.setLevel(brainId),
    });
    this.host.subscribeToDocRevision(() => this.boardControls.update(this._brainIds));
    this.subscribeToHasTypeScript(() => {
      this._hasTypeScript =
        this.host.activeProjectManifest !== undefined &&
        [this.projectFileSystem.exportSnapshot(), ...this.host.installedExtensionContent.values()].some((files) =>
          holdsTypeScript(files.keys())
        );
    });
    // The instance-list listener fires on fleet changes (add/remove/flash), not on per-tick device updates.
    this.simulator.subscribeToInstances(() => {
      this.settleMicrobitView();
      this._speakerAudio.retain(new Set(this.simulator.getInstances().map((instance) => instance.id)));
    });
    // Route each instance's VM fiber faults into the faulting brain's runtime-fault buffer.
    this.simulator.subscribeToFiberFaults((fault) => {
      this.recordRuntimeFault(fault);
    });
    // Feed each device's speaker snapshot to the audio renderer every frame.
    this.simulator.subscribeToFrame(() => {
      for (const instance of this.simulator.getInstances()) {
        this._speakerAudio.sync(instance.id, instance.snapshot().speaker.playing);
      }
    });
    // The card is taken before the edits that wait restart the micro:bits.
    this.host.onProjectSaving(() => {
      void this.saveCardBoards();
    });
    this.brainEdits = createLiveBrainEdits(host, () => {
      this.rebuildBrains();
      this.notifyBrainsChanged();
    });
    this.brainEdits.setRunner((brainId) => this.reflashBrain(brainId));
    this.brainEdits.followTurns(this.assistant);
    this.host.onProjectUnloading(() => {
      this.letGoOfProject();
    });
    this.host.onProjectLoaded(() => {
      // A project opened after the page has started never connects its bridge by itself. The project
      // the page starts with is taken up in `initialize`, which keeps the saved toggle.
      this.takeUpProject({ bridgeEnabled: false });
    });
    this.host.projectManager.onActiveProjectChange((project) => {
      if (!project) {
        this.setView("home");
      }
    });
    if (folderSession) {
      this.host.onCompilerControlledFilesChanged(() => {
        this.publishCompilerControlledFiles();
      });
    }
  }

  /** Creates the store with the core module and the active device profile's module installed. */
  static async create(): Promise<MicrobitSimEnvironmentStore> {
    // The one place this app declares its device; the module and the build profile both derive from it.
    const activeProfile = getWodalDeviceProfile(WodalDeviceProfileId.MICROBIT_V2);
    const appSettings = loadAppSettings();
    const folderSession = isFolderHostMode() ? await connectMicrobitFolderSession() : undefined;
    const publishFolderDiagnostics = folderSession ? createFolderCompileDiagnosticsPublisher(folderSession) : undefined;
    const projectStore = folderSession ? folderSession.store : await createIdbProjectStore(appName);
    let instanceRef: MicrobitSimEnvironmentStore | undefined;
    const host = new AppEnvironmentHost({
      projectManager: new ProjectManager(projectStore, {
        filesystemOptions: {
          shouldExclude: (path) => isCompilerControlledPath(path, microbitMounts),
        },
        ...(folderSession ? {} : { lock: createWebLocksProjectLock(appName), allowsNoProject: true }),
        defaultExtensions: microbitDefaultExtensions,
      }),
      modules: [coreModule(), createWodalSharedModule(), activeProfile.createWendooModule()],
      numerics: createProfileNumerics(activeProfile.numberPrecision),
      localizer: createDefaultLocalizer(),
      mounts: microbitMounts,
      embeddedExtensions: microbitEmbeddedExtensions,
      extensionFetchTransport: createJsDelivrExtensionTransport(),
      catalogMoves: microbitLibraryCatalogMoves,
      approvedCatalogEntry: microbitApprovedCatalogEntry,
      ...(folderSession ? {} : { bridgeUrl: appSettings.vscodeBridgeUrl }),
      loadBindingToken,
      saveBindingToken,
      rng: createEntropySeededRng(),
      onDidCompile: (result, tileResult) => {
        instanceRef?.handleProjectCompiled(tileResult);
        publishFolderDiagnostics?.(result.files);
      },
    });
    const instance = new MicrobitSimEnvironmentStore(host, activeProfile, folderSession);
    instanceRef = instance;
    instance._appSettings = appSettings;
    return instance;
  }

  /**
   * Opens the project this tab had open before a reload, or leaves none open.
   * In folder host mode it opens the workspace folder's project and applies
   * each change the host observes in the folder. A page that shows no project
   * does not call it.
   */
  async initialize(): Promise<void> {
    await this.host.initialize(DEFAULT_PROJECT_NAME);
    if (this.host.activeProjectManifest) {
      this.takeUpProject();
      await this._projectRestored;
    }
    if (this._folderSession) {
      this._folderSession.onExternalChange((change) => {
        this.host.applyExternalProjectFileChange(change);
        if (change.action === "write" && change.path === WENDOO_JSON_PATH) {
          void this.refreshFromExternalManifest();
        }
      });
      this.publishCompilerControlledFiles();
      return;
    }
    this.host.initBridge();
    if (this._uiPreferences.bridgeEnabled) {
      this.connectBridge();
    }
    this.onAppSettingsChange((settings, prev) => {
      if (settings.vscodeBridgeUrl !== prev.vscodeBridgeUrl) {
        this.host.updateBridgeUrl(settings.vscodeBridgeUrl);
      }
    });
  }

  /** Visibility of the app's top-level chrome sections for the current mode. */
  get chrome(): AppChrome {
    return this._chrome;
  }

  /**
   * Print sink for the current mode: a transport routing the printable
   * document to the host in folder mode, or undefined in browser mode (where
   * printing uses `window.print()`).
   */
  get printTransport(): PrintTransport | undefined {
    return this._printTransport;
  }

  /**
   * Takes up the project just loaded: its preferences, its files, its brain
   * list and its fleet. The view turns to it once all are restored. `overrides`
   * stand in place of its stored preferences.
   */
  private takeUpProject(overrides: Partial<UiPreferences> = {}): void {
    const { id } = this.host.projectManager.activeProject!.manifest;
    this.setUiPreferences({ ...loadUiPreferences(id), ...overrides });
    this._stopWatchingFiles = this.projectFileSystem.onLocalChange(() => this.bumpVfsRevision());
    this.bumpVfsRevision();
    this._projectRestored = this.restoreProject(id);
  }

  /**
   * Restores the brain list and the fleet of the project `id`, sets its time running and shows it.
   * No change of project begins while this runs, and nothing is restored when
   * `id` is no longer open by its turn.
   */
  private async restoreProject(id: string): Promise<void> {
    await this.host.projectManager.whileOpen(id, async () => {
      await this.restoreBrainList(id);
      // Drop any reflash the load-time compile queued.
      this._userCodeReflasher.cancelPending();
      this.simulator.start();
      this.setView("project");
    });
  }

  /** Lets go of everything held for the project that is unloading, and writes none of it. */
  private letGoOfProject(): void {
    // Without an owner the brain list and the fleet are not written, so emptying them stores nothing.
    this._brainListProjectId = undefined;
    this._stopWatchingFiles?.();
    this._stopWatchingFiles = undefined;
    this.setUiPreferences({ ...DEFAULT_UI_PREFS });
    this.simulator.stop();
    this.simulator.setInstances([]);
    this._userCodeReflasher.cancelPending();
    this._brainIds = [];
    this.boardControls.update([]);
    this.rebuildBrains();
    this.notifyBrainsChanged();
    this._runtimeFaults.clear();
    this.notifyRuntimeFaultsChanged();
  }

  private setView(view: AppView): void {
    if (view === this._view) {
      return;
    }
    this._view = view;
    for (const listener of this._viewListeners) {
      listener();
    }
  }

  /**
   * What to show now, for `useSyncExternalStore`. `project` from when a
   * project's brain list and fleet have been restored until none is open any
   * more, so it stays while one project takes the place of another. Always
   * `project` in folder host mode.
   */
  getView = (): AppView => {
    return this._view;
  };

  /** Subscribes to {@link getView}. Returns an unsubscribe function. */
  subscribeToView = (listener: () => void): (() => void) => {
    this._viewListeners.add(listener);
    return () => {
      this._viewListeners.delete(listener);
    };
  };

  /**
   * Brings the micro:bit shown and the view in step with the project's micro:bits. Where the one
   * shown is gone, another of its brain takes its place, or else the first of the project.
   */
  private settleMicrobitView(): void {
    const isRestored = this._brainListProjectId !== undefined;
    const microbits = isRestored ? this.simulator.getInstances() : [];
    const last = this._shownMicrobit;
    const { shownMicrobitId, showsAllMicrobits } = this._uiPreferences;
    const shown =
      microbits.find(({ id }) => id === shownMicrobitId) ??
      microbits.find(({ brainId }) => brainId === last?.brainId) ??
      microbits[0];
    if (shown && shown.id !== shownMicrobitId) {
      this.updateUiPreferences({ shownMicrobitId: shown.id });
    }
    const view = isRestored && (showsAllMicrobits || !shown) ? "all" : "one";
    if (shown === last && view === this._microbitView) {
      return;
    }
    this._shownMicrobit = shown;
    this._microbitView = view;
    for (const listener of this._microbitViewListeners) {
      listener();
    }
  }

  /** What the open project shows, for `useSyncExternalStore`. Always `all` for a project without micro:bits. */
  getMicrobitView = (): MicrobitView => {
    return this._microbitView;
  };

  /**
   * The micro:bit that the view of one shows, and comes back to from the view of all, for
   * `useSyncExternalStore`. Undefined for a project without micro:bits and until one is restored.
   */
  getShownMicrobit = (): SimulatorInstance | undefined => {
    return this._shownMicrobit;
  };

  /** Subscribes to {@link getMicrobitView} and {@link getShownMicrobit}. Returns an unsubscribe function. */
  subscribeToMicrobitView = (listener: () => void): (() => void) => {
    this._microbitViewListeners.add(listener);
    return () => {
      this._microbitViewListeners.delete(listener);
    };
  };

  /** Turns to the view of one, on the micro:bit `id`. Does nothing when the open project has no such micro:bit. */
  showMicrobit(id: string): void {
    if (!this.simulator.getInstances().some((instance) => instance.id === id)) {
      return;
    }
    this.updateUiPreferences({ shownMicrobitId: id, showsAllMicrobits: false });
    this.settleMicrobitView();
  }

  /**
   * Turns to the view of one, on the first micro:bit of the brain `brainId`, as {@link showMicrobit}
   * does. The brain opens at the page of its first problem, or, without one on a page, where it was left.
   */
  showBrain(brainId: string): void {
    const first = this.simulator.getInstances().find((instance) => instance.brainId === brainId);
    if (first) {
      const pageId = this.pageOfFirstProblem(brainId);
      if (pageId !== undefined) {
        this.brainEdits.open(brainId)?.showPageOfId(pageId);
      }
      this.showMicrobit(first.id);
    }
  }

  /** Id of the first page of a brain with a problem on it: one that stops the brain, where it is stopped. */
  private pageOfFirstProblem(brainId: string): string | undefined {
    const isStopped = this.isBrainStopped(brainId);
    const pagesWithProblem = this.getBrainDiagnostics(brainId)
      .filter(({ severity }) => !isStopped || severity === "error")
      .map(({ pageId }) => pageId);
    const pages = this.host.getCachedBrain(brainId)?.pages().toArray() ?? [];
    return pages.map((page) => page.pageId()).find((pageId) => pagesWithProblem.includes(pageId));
  }

  /** Turns to the view of all micro:bits. */
  showAllMicrobits(): void {
    this.updateUiPreferences({ showsAllMicrobits: true });
    this.settleMicrobitView();
  }

  /** Caller-owned Wendoo environment shared across the app. */
  get env(): WendooEnvironment {
    return this.host.env;
  }

  /** Durable project lifecycle manager. */
  get projectManager(): ProjectManager {
    return this.host.projectManager;
  }

  /** Active project file system. Throws `NO_ACTIVE_PROJECT` when no project is open. */
  get projectFileSystem(): ProjectFileSystem {
    return this.host.projectFileSystem;
  }

  /**
   * File system the VFS asset-url provider resolves assets from: the raw
   * project files plus compiler-controlled files, including the
   * installed-extensions tree, so extension tile icons and docs resolve.
   * Throws `NO_ACTIVE_PROJECT` when no project is open.
   */
  get servedProjectFileSystem(): ProjectFileSystem {
    return this.host.servedProjectFileSystem;
  }

  /** Manifest of the active project, or undefined when none is open. */
  get activeProjectManifest(): ProjectManifest | undefined {
    return this.host.activeProjectManifest;
  }

  /** Registers a listener fired after a project finishes loading. */
  onProjectLoaded(listener: () => void): () => void {
    return this.host.onProjectLoaded(listener);
  }

  /** Registers a listener fired before the active project unloads. It is told why the project closes. */
  onProjectUnloading(listener: (reason: ProjectChangeReason) => void): () => void {
    return this.host.onProjectUnloading(listener);
  }

  /** Creates a copy of the starter project under the next free name and opens it. Resolves once it is shown. */
  async createProject(): Promise<void> {
    await this.openCopyOfDocument(starterDocument, (_, taken) => nextProjectName(taken));
  }

  /**
   * Creates a copy of a shipped example, named as the example or by the next
   * free number after it, and opens it. Resolves once it is shown.
   */
  async openCopyOfExample({ document }: ShippedExample): Promise<void> {
    await this.openCopyOfDocument(document, freeProjectName);
  }

  /**
   * Creates a project from the text of a shipped document and opens it.
   * `nameOf` names it, from the document's name and the names already taken.
   */
  private async openCopyOfDocument(
    document: string,
    nameOf: (documentName: string, taken: readonly string[]) => string
  ): Promise<void> {
    const taken = (await this.projectManager.listProjects()).map((project) => project.name);
    const { content } = readProjectDocument(document, appName);
    const { projectId, diagnostics } = await createProjectFromDocument(document, appName, this.projectManager, {
      name: nameOf(content?.name ?? "", taken),
      appChunkCallback: translateMicrobitSimAppChunk,
    });
    if (projectId === undefined) {
      throw new Error(`the shipped project was not created: ${diagnostics[0]?.message}`);
    }
    await this.switchProject(projectId);
  }

  /** Opens a project of the active collection. Resolves once it is shown. */
  async switchProject(id: string): Promise<void> {
    await this.host.switchProject(id);
    await this._projectRestored;
  }

  /** Saves and closes the open project. Rejects, with the project still open, when it cannot be saved. */
  async closeProject(): Promise<void> {
    await this.host.closeProject();
  }

  /** Deletes a project that is not open, with what its card shows and its UI preferences. */
  async deleteProject(id: string): Promise<void> {
    await this.projectManager.delete(id);
    deleteUiPreferences(id);
    try {
      await this.projectManager.deleteAppData(CARD_BOARDS_KEY, id);
    } catch (error) {
      logger.error("[microbit-sim] deleting the card of a deleted project failed", error);
    }
  }

  /**
   * Stores what the open project's card shows, from its displays as they are
   * now. The write is handed to the store before this returns, so a later
   * {@link loadCardBoards} reads it. Never rejects. Stores nothing while no
   * brain list has been restored, after a load that could not read a stored record,
   * and in folder host mode.
   */
  async saveCardBoards(): Promise<void> {
    if (this._folderSession || this._brainListProjectId === undefined || this.host.projectRecordFailure) {
      return;
    }
    const boards = cardBoardsOf(
      this.simulator
        .getInstances()
        .map((instance) => ({ leds: instance.snapshot().display.pixels, color: instance.color }))
    );
    try {
      await this.projectManager.saveAppData(CARD_BOARDS_KEY, JSON.stringify(boards), this._brainListProjectId);
    } catch (error) {
      logger.error("[microbit-sim] saving what the project's card shows failed", error);
    }
  }

  /**
   * What the card of the project `id`, open or not, shows. A project with no
   * readable record of it shows its stored micro:bits dark, or one where it has
   * none.
   */
  async loadCardBoards(id: string): Promise<CardBoards> {
    const shown = parseCardBoards(await this.readAppData(CARD_BOARDS_KEY, id));
    if (shown) {
      return shown;
    }
    const { brains } = parseBrainList(await this.readAppData(BRAIN_LIST_KEY, id));
    const microbits = brains.flatMap((brain) => brain.microbits);
    return darkCardBoards(microbitColorsOf(id, microbits.length > 0 ? microbits : [{}]));
  }

  /** Renames the active project. */
  async renameProject(name: string): Promise<void> {
    await this.host.updateProjectMetadata({ name });
    for (const listener of this._activeProjectListeners) {
      listener();
    }
  }

  /** Imports a `.wendoo` file as a new durable project and opens it on success. Resolves once it is shown. */
  async importProject(file: File): Promise<ImportResult> {
    const result = await importProjectDocument(file, appName, this.host.projectManager, {
      appChunkCallback: translateMicrobitSimAppChunk,
    });
    if (result.success && result.projectId) {
      await this.switchProject(result.projectId);
    }
    return result;
  }

  /**
   * Exports the active project as a shared `.wendoo` document string, the edits
   * still waiting included. Rejects when those could not be saved.
   */
  async exportProject(): Promise<string> {
    if (!(await this.brainEdits.flush())) {
      throw new Error("the edited brains could not be saved, so an export would lack them");
    }
    return buildMicrobitSimExportDocument(this.host.projectManager, this.brainListSnapshot());
  }

  /** Subscribes to active-project changes for `useSyncExternalStore`. */
  subscribeToActiveProject = (listener: () => void): (() => void) => {
    this._activeProjectListeners.add(listener);
    const unsubscribe = this.host.projectManager.onActiveProjectChange(listener);
    return () => {
      this._activeProjectListeners.delete(listener);
      unsubscribe();
    };
  };

  /** Snapshot of the active project name for `useSyncExternalStore`. */
  getActiveProjectName = (): string => {
    return this.host.activeProjectManifest?.name ?? "(no project)";
  };

  /** Creates a brain seeded from an empty definition, running on a micro:bit of its own. */
  async addBrain(name: string): Promise<string> {
    const brainDef = this.env.withServices((services) => BrainDef.emptyBrainDef(services, name));
    // Invariant: microbit-sim keys host brain storage by the brain's own id.
    const id = brainDef.id();
    await this.saveNewBrain(id, brainDef);
    return id;
  }

  /**
   * Imports a brain from a serialized `.brain` file and adds it to the brain list,
   * running on a micro:bit of its own. A file id already used by an existing brain
   * is replaced with a fresh one. Returns the imported brain's id. Throws when the file is not a valid brain.
   */
  async importBrain(file: File): Promise<string> {
    const plain = JSON.parse(await file.text()) as { id?: unknown };
    if (typeof plain.id === "string" && this._brainIds.includes(plain.id)) {
      plain.id = undefined;
    }
    const brainDef = this.env.deserializeBrainJsonFromPlain(plain, this.activeProjectId());
    if (brainDef.pages().size() === 0) {
      brainDef.appendNewPage();
    }
    const id = brainDef.id();
    await this.saveNewBrain(id, brainDef);
    return id;
  }

  /**
   * Stores a brain in the open project, adds it to the brain list and runs it on
   * a micro:bit of its own, unless that project has closed meanwhile.
   */
  private async saveNewBrain(id: string, brainDef: IBrainDef): Promise<void> {
    const projectId = this.activeProjectManifest?.id;
    await this.host.saveBrainForKey(id, brainDef);
    if (this._brainListProjectId !== projectId) {
      return;
    }
    if (!this._brainIds.includes(id)) {
      this._brainIds = [...this._brainIds, id];
      this.startMicrobit(id);
      this.boardControls.update(this._brainIds);
    }
    this.rebuildBrains();
    this.notifyBrainsChanged();
    await this.persistBrainList();
  }

  /** Removes a brain and its stored definition, with its edits, its micro:bits and its runtime faults. */
  async removeBrain(id: string): Promise<void> {
    this.brainEdits.forget(id);
    const projectId = this.activeProjectManifest?.id;
    await this.host.removeBrain(id);
    if (this._brainListProjectId !== projectId) {
      return;
    }
    this._brainIds = this._brainIds.filter((brainId) => brainId !== id);
    this.boardControls.update(this._brainIds);
    this.simulator.setInstances(this.simulator.getInstances().filter(({ brainId }) => brainId !== id));
    this.rebuildBrains();
    this.notifyBrainsChanged();
    this.forgetRuntimeFaults(id);
    await this.persistBrainList();
  }

  /**
   * Renames a brain, as an edit that the brain's editor can undo, and hands the
   * edit over at once. Does nothing when the project has no such brain.
   */
  async renameBrain(id: string, name: string): Promise<void> {
    const state = this.brainEdits.open(id);
    if (!state) {
      return;
    }
    state.history.executeCommand(new RenameBrainCommand(state.brainDef, name));
    // Not `close()`, which would end the session of an editor that shows this brain.
    await this.brainEdits.flush();
  }

  /** A brain of the open project with every edit made so far, or undefined when it is not loaded. */
  private brainAsEdited(id: string): IBrainDef | undefined {
    // The host has each brain cached before the saves settle.
    void this.brainEdits.flush();
    return this.host.getCachedBrain(id);
  }

  /** Namespace of the active project; persisted brain JSON is relative to it. */
  private activeProjectId(): string {
    return this.host.projectManager.activeProject!.manifest.id;
  }

  /** Serializes a brain into portable `.brain` JSON text, or undefined when it cannot be loaded. */
  async exportBrainSource(id: string): Promise<string | undefined> {
    const brainDef = this.brainAsEdited(id);
    if (!brainDef) {
      return undefined;
    }
    return JSON.stringify(this.host.serializeBrainForStorage(brainDef), null, 2);
  }

  /**
   * Returns the live build input for a specific brain by id, the edits still
   * waiting included, or undefined when it is not loaded.
   */
  getBuildInputForBrain(brainId: string): WodalBuildInput | undefined {
    return this.brainAsEdited(brainId) && this.buildInputForBrain(brainId);
  }

  /** Assembles the WODAL build input for a specific brain, or undefined when it is not loaded. */
  private buildInputForBrain(brainId: string): WodalBuildInput | undefined {
    const brainDef = this.host.getCachedBrain(brainId);
    return brainDef && { brainDef, environment: this.env, deviceProfile: this.activeDeviceProfile };
  }

  /** Builds the brain `brainId` and runs it on its micro:bit `instanceId`. */
  private runBrainOn(instanceId: string, brainId: string): void {
    const input = this.buildInputForBrain(brainId);
    if (input) {
      this.simulator.flash(instanceId, input);
    }
  }

  /**
   * Adds a micro:bit to a brain of the open project and runs the brain on it.
   * Resolves with its id once it is stored. Does nothing when the project has no such brain.
   */
  async addMicrobit(brainId: string): Promise<string | undefined> {
    if (!this._brainIds.includes(brainId)) {
      return undefined;
    }
    const id = this.startMicrobit(brainId);
    await this.persistBrainList();
    return id;
  }

  /**
   * Makes a micro:bit for the brain `brainId`, in the color the project has least of, and runs the
   * brain on it. Returns its id.
   */
  private startMicrobit(brainId: string): string {
    const color = colorOfAddedMicrobit(this.simulator.getInstances().map((instance) => instance.color));
    const { id } = this.simulator.addInstance(brainId, color);
    this.runBrainOn(id, brainId);
    return id;
  }

  /** Deletes a micro:bit. Resolves once that is stored. Does nothing for the last one of its brain. */
  async removeMicrobit(instanceId: string): Promise<void> {
    const instances = this.simulator.getInstances();
    const brainId = instances.find(({ id }) => id === instanceId)?.brainId;
    if (instances.filter((instance) => instance.brainId === brainId).length < 2) {
      return;
    }
    this.simulator.removeInstance(instanceId);
    await this.persistBrainList();
  }

  /** Restarts the brain of a micro:bit from a fresh build. */
  resetInstance(instanceId: string): void {
    const instance = this.simulator.getInstances().find(({ id }) => id === instanceId);
    if (instance) {
      this.runBrainOn(instanceId, instance.brainId);
    }
  }

  /** Gives every micro:bit of the brain `brainId` its latest definition, and restarts those whose program it changes. */
  reflashBrain(brainId: string): void {
    const input = this.buildInputForBrain(brainId);
    if (input) {
      if (this.simulator.reflash(brainId, input)) {
        this.forgetRuntimeFaults(brainId);
      }
      this.boardControls.update(this._brainIds);
    }
  }

  /** Puts every micro:bit of the brain `brainId` level, whatever posture it was given. */
  private setLevel(brainId: string): void {
    for (const instance of this.simulator.getInstances()) {
      if (instance.brainId === brainId) {
        instance.gestureInjector.select(AccelerometerGesture.None);
      }
    }
  }

  /** True when brains flash to a physical micro:bit by writing the built hex onto its USB drive. */
  get flashesViaMicrobitDrive(): boolean {
    return this._folderSession !== undefined;
  }

  /**
   * Writes a built firmware hex file to the root of the mounted MICROBIT
   * drive. Rejects with a `FolderSessionError` carrying
   * `REMOVABLE_VOLUME_NOT_FOUND` when the drive is not mounted, or
   * `WRITE_FAILED` when the copy fails.
   */
  async writeHexToMicrobitDrive(filename: string, hex: string): Promise<void> {
    if (!this._folderSession) {
      throw new Error("Flashing to the micro:bit drive requires a folder session");
    }
    await this._folderSession.writeRemovableVolumeFile(MICROBIT_VOLUME_NAME, filename, hex);
  }

  /**
   * Reacts to a finished project compile by reflashing flashed instances whose brains use a user
   * action the compile changed.
   */
  private handleProjectCompiled(tileResult: UserTileApplyResult | undefined): void {
    this._userCodeReflasher.onActionsChanged(tileResult?.changedActionKeys ?? []);
  }

  /** Subscribes to brain-list or selection changes for `useSyncExternalStore`. */
  subscribeToBrains = (listener: () => void): (() => void) => {
    this._brainsListeners.add(listener);
    return () => {
      this._brainsListeners.delete(listener);
    };
  };

  /** Snapshot of the brain list for `useSyncExternalStore`. */
  getBrains = (): readonly BrainRecord[] => {
    return this._brains;
  };

  /** Subscribes to brain-diagnostics revision changes for `useSyncExternalStore`. Returns an unsubscribe function. */
  subscribeToBrainDiagnostics = (listener: () => void): (() => void) => {
    return this.host.subscribeToBrainDiagnostics(listener);
  };

  /** Snapshot of the current brain-diagnostics revision for `useSyncExternalStore`. */
  getBrainDiagnosticsRevision = (): number => {
    return this.host.getBrainDiagnosticsRevision();
  };

  /** Subscribes to workspace-compile diagnostic changes for `useSyncExternalStore`. Returns an unsubscribe function. */
  subscribeToCompileDiagnostics = (listener: () => void): (() => void) => {
    return this.host.subscribeToCompileDiagnostics(listener);
  };

  /** Snapshot of the latest workspace compile's diagnostics for `useSyncExternalStore`; empty when clean. */
  getCompileDiagnosticsSnapshot = (): readonly WorkspaceCompileDiagnostic[] => {
    return this.host.getCompileDiagnosticsSnapshot();
  };

  /**
   * The verbatim error diagnostics a brain surfaces: the stored per-rule
   * typecheck errors, the compile diagnostics of any broken user tile the brain
   * uses (deduplicated per distinct tile key), and the latest build/link/load
   * failure of any of its micro:bits. These are the persistent compile/flash
   * problems. Empty when the brain is not cached or is clean. Transient runtime
   * faults are not included here; see {@link getBrainRuntimeFaults}.
   */
  getBrainDiagnostics(brainId: string): readonly BrainDiagnosticEntry[] {
    const brain = this.host.getCachedBrain(brainId);
    if (!brain) {
      return [];
    }
    return [
      ...collectBrainErrorDiagnostics(brain),
      ...collectBrainTileCompileDiagnostics(brain, (key) => this.host.getTileCompileDiagnostics(key)),
      ...this.simulator.flashDiagnosticsForBrain(brainId).map(flashDiagnosticToEntry),
    ];
  }

  /**
   * Whether the brain currently surfaces any error diagnostic, i.e. whether
   * {@link getBrainDiagnostics} is non-empty. A status boolean for surfaces that
   * reflect a brain's error state without exposing the error details. Transient
   * runtime faults are not counted; see {@link getBrainRuntimeFaults}.
   */
  brainHasErrors(brainId: string): boolean {
    return this.getBrainDiagnostics(brainId).length > 0;
  }

  /** Whether the brain runs on none of its micro:bits, since it could not be built or loaded. */
  isBrainStopped(brainId: string): boolean {
    return this.simulator.flashDiagnosticsForBrain(brainId).length > 0;
  }

  /**
   * The bounded buffer of VM fiber faults raised by the micro:bits of this brain,
   * the latest to appear last, verbatim. One that repeats, on whichever micro:bit, is in it once.
   * Empty when the brain has no recorded faults. The same array until a fault is recorded or
   * dropped, with {@link subscribeToRuntimeFaults} for `useSyncExternalStore`.
   */
  getBrainRuntimeFaults(brainId: string): readonly BrainRuntimeFault[] {
    return this._runtimeFaults.get(brainId) ?? NO_FAULTS;
  }

  /** Subscribes to runtime-fault buffer changes for `useSyncExternalStore`. Returns an unsubscribe function. */
  subscribeToRuntimeFaults = (listener: () => void): (() => void) => {
    this._runtimeFaultsListeners.add(listener);
    return () => {
      this._runtimeFaultsListeners.delete(listener);
    };
  };

  /** Snapshot of the current runtime-fault revision for `useSyncExternalStore`; bumped as a fault is recorded or dropped. */
  getRuntimeFaultsRevision = (): number => {
    return this._runtimeFaultsRevision;
  };

  /**
   * Appends a fiber fault to its brain's bounded buffer and notifies subscribers. Does nothing for a
   * fault with no brain, and for one of the code and message of a fault in the buffer.
   */
  private recordRuntimeFault(fault: InstanceFiberFault): void {
    if (!fault.brainId) {
      return;
    }
    const existing = this.getBrainRuntimeFaults(fault.brainId);
    const recorded = runtimeFaultToEntry(fault);
    if (existing.some(({ code, message }) => code === recorded.code && message === recorded.message)) {
      return;
    }
    const next = [...existing, recorded];
    const capped =
      next.length > MicrobitSimEnvironmentStore.RUNTIME_FAULT_CAP
        ? next.slice(next.length - MicrobitSimEnvironmentStore.RUNTIME_FAULT_CAP)
        : next;
    this._runtimeFaults.set(fault.brainId, capped);
    this.notifyRuntimeFaultsChanged();
  }

  /** Drops the faults of the brain `brainId`, which is gone or runs another program now. */
  private forgetRuntimeFaults(brainId: string): void {
    if (this._runtimeFaults.delete(brainId)) {
      this.notifyRuntimeFaultsChanged();
    }
  }

  private notifyRuntimeFaultsChanged(): void {
    this._runtimeFaultsRevision++;
    for (const listener of this._runtimeFaultsListeners) {
      listener();
    }
  }

  // -- App settings (global) --

  /** Snapshot of the current global app settings for `useSyncExternalStore`. */
  getAppSettings = (): AppSettings => {
    return this._appSettings;
  };

  /** Subscribes to app-settings changes for `useSyncExternalStore`. Returns an unsubscribe function. */
  subscribeToAppSettings = (listener: () => void): (() => void) => {
    return this.onAppSettingsChange(listener);
  };

  /**
   * Merges a patch into the global app settings, persists the result, and notifies listeners.
   * A blank address field is reset to its default.
   */
  updateAppSettings(patch: Partial<AppSettings>): void {
    const prev = this._appSettings;
    this._appSettings = normalizeAppSettings({ ...this._appSettings, ...patch });
    persistAppSettings(this._appSettings);
    for (const fn of this._appSettingsListeners) {
      fn(this._appSettings, prev);
    }
  }

  /** Registers a listener fired after app settings change. Returns an unsubscribe function. */
  onAppSettingsChange(fn: AppSettingsListener): () => void {
    this._appSettingsListeners.add(fn);
    return () => {
      this._appSettingsListeners.delete(fn);
    };
  }

  // -- UI preferences (per-project) --

  /** Snapshot of the active project's UI preferences for `useSyncExternalStore`. */
  getUiPreferences = (): UiPreferences => {
    return this._uiPreferences;
  };

  /** Subscribes to {@link getUiPreferences}. Returns an unsubscribe function. */
  subscribeToUiPreferences = (listener: () => void): (() => void) => {
    this._uiPreferencesListeners.add(listener);
    return () => {
      this._uiPreferencesListeners.delete(listener);
    };
  };

  private setUiPreferences(preferences: UiPreferences): void {
    this._uiPreferences = preferences;
    for (const listener of this._uiPreferencesListeners) {
      listener();
    }
  }

  /** Merges a patch into the active project's UI preferences, and into the stored ones. */
  updateUiPreferences(patch: Partial<UiPreferences>): void {
    this.setUiPreferences({ ...this._uiPreferences, ...patch });
    const projectId = this.host.projectManager.activeProject?.manifest.id;
    if (projectId) {
      persistUiPreferences(projectId, { ...loadUiPreferences(projectId), ...patch });
    }
  }

  // -- Doc revision (delegate) --

  /** Subscribes to doc-revision changes (bumped when user tiles install) for `useSyncExternalStore`. */
  subscribeToDocRevision = (listener: () => void): (() => void) => {
    return this.host.subscribeToDocRevision(listener);
  };

  /** Snapshot of the current doc revision for `useSyncExternalStore`. */
  getDocRevisionSnapshot = (): number => {
    return this.host.getDocRevisionSnapshot();
  };

  /**
   * Whether the open project has TypeScript of its own, or a library with TypeScript that the person
   * installed, for `useSyncExternalStore`.
   */
  getHasTypeScript = (): boolean => {
    return this._hasTypeScript;
  };

  /** Subscribes to {@link getHasTypeScript}. Returns an unsubscribe function. */
  subscribeToHasTypeScript = (listener: () => void): (() => void) => {
    // A file of the project changes the one, a library the other.
    const unsubscribers = [this.host.subscribeToVfsRevision(listener), this.host.subscribeToDocRevision(listener)];
    return () => {
      for (const unsubscribe of unsubscribers) {
        unsubscribe();
      }
    };
  };

  // -- Extension resolution warnings (delegate) --

  /** Subscribes to extension-resolution warning changes for `useSyncExternalStore`. Returns an unsubscribe function. */
  subscribeToResolutionWarnings = (listener: () => void): (() => void) => {
    return this.host.subscribeToResolutionWarnings(listener);
  };

  /** Snapshot of the active project's latest extension-resolution warnings for `useSyncExternalStore`. */
  getResolutionWarningsSnapshot = (): readonly ExtensionResolutionWarning[] => {
    return this.host.getResolutionWarningsSnapshot();
  };

  // -- VFS revision (delegate) --

  /** Bumps the VFS revision, signaling subscribers that the project filesystem snapshot changed. */
  bumpVfsRevision(): void {
    this.host.bumpVfsRevision();
  }

  /** Subscribes to VFS revision changes for `useSyncExternalStore`. Returns an unsubscribe function. */
  subscribeToVfsRevision = (listener: () => void): (() => void) => {
    return this.host.subscribeToVfsRevision(listener);
  };

  /** Snapshot of the current VFS revision for `useSyncExternalStore`. */
  getVfsRevisionSnapshot = (): number => {
    return this.host.getVfsRevisionSnapshot();
  };

  /**
   * Resolves a compiler-minted `/vfs/<path>` asset URL to an object URL over
   * the served project file system, cached per VFS revision. Other URLs pass
   * through unchanged.
   */
  resolveVfsAssetUrl(url: string): string {
    return this._vfsAssetUrlProvider.resolveAssetUrl(url);
  }

  // -- Bridge (delegate) --

  /**
   * Switches the VS Code bridge of the open project on, which connects it, or off, which ends its
   * session and forgets its binding token. The project keeps the choice.
   */
  setBridgeEnabled(bridgeEnabled: boolean): void {
    this.updateUiPreferences({ bridgeEnabled });
    if (bridgeEnabled) {
      this.connectBridge();
    } else {
      this.host.endBridge();
      clearBindingToken();
    }
  }

  /** Starts the VS Code bridge connection, lazily initializing the bridge handle if needed. */
  connectBridge(): void {
    this.host.connectBridge();
  }

  /** Subscribes to bridge connection-status changes for `useSyncExternalStore`. */
  subscribeToBridgeStatus = (listener: () => void): (() => void) => {
    return this.host.subscribeToBridgeStatus(listener);
  };

  /** Snapshot of the current bridge connection status for `useSyncExternalStore`. */
  getBridgeStatusSnapshot = (): AppBridgeState => {
    return this.host.getBridgeStatusSnapshot();
  };

  /** Subscribes to bridge join-code changes for `useSyncExternalStore`. */
  subscribeToBridgeJoinCode = (listener: () => void): (() => void) => {
    return this.host.subscribeToBridgeJoinCode(listener);
  };

  /** Snapshot of the current bridge join code, or undefined when none is active. */
  getBridgeJoinCodeSnapshot = (): string | undefined => {
    return this.host.getBridgeJoinCodeSnapshot();
  };

  /** Subscribes to bridge error-code changes for `useSyncExternalStore`. */
  subscribeToBridgeErrorCode = (listener: () => void): (() => void) => {
    return this.host.subscribeToBridgeErrorCode(listener);
  };

  /** Stable code of the failure that ended the bridge's latest connection, or undefined when none did. */
  getBridgeErrorCodeSnapshot = (): BridgeSessionErrorCode | undefined => {
    return this.host.getBridgeErrorCodeSnapshot();
  };

  /** Subscribes to bridge pairing changes for `useSyncExternalStore`. */
  subscribeToBridgePaired = (listener: () => void): (() => void) => {
    return this.host.subscribeToBridgePaired(listener);
  };

  /** Whether the bridge's session is connected with VS Code: welcomed, and VS Code not away since. */
  getBridgePairedSnapshot = (): boolean => {
    return this.host.getBridgePairedSnapshot();
  };

  /**
   * Unlocks simulator audio on a user gesture. Browsers block the Web Audio API
   * until the user interacts with the page; call this from the first click or
   * keypress so built-in sounds become audible.
   */
  unlockAudio(): void {
    this._speakerAudio.unlock();
  }

  /**
   * Saves what the project's card shows and the project changes still waiting out
   * a save delay: brains and project files. Resolves when the writes settle and
   * does not reject when one fails.
   */
  async flushPendingSaves(): Promise<void> {
    // The card is taken before the edits that wait restart the micro:bits.
    await Promise.all([this.saveCardBoards(), this.brainEdits.flush(), this.projectManager.flushAutoSave()]);
  }

  /** Starts saving pending changes, then releases the host resources owned by this store. */
  dispose(): void {
    void this.brainEdits.flush();
    this._userCodeReflasher.cancelPending();
    this.simulator.stop();
    this._speakerAudio.dispose();
    this._folderSession?.dispose();
    this.host.dispose();
  }

  /**
   * Publishes the compiler-controlled file set and the installed
   * fetched-extension provenance to the folder-session host. A no-op outside
   * a folder session or before the compiler is wired.
   */
  private publishCompilerControlledFiles(): void {
    if (!this._folderSession) {
      return;
    }
    const files = this.host.getCompilerControlledFiles();
    if (!files) {
      return;
    }
    this._folderSession.publishCompilerControlledFiles(files, this.host.getInstalledExtensionMetadata());
  }

  /**
   * Applies an external `wendoo.json` edit to the live app state: the brain
   * cache reconciles against the stored brains, the editing states take the
   * changed brains up, then the brain list and the micro:bits. Only new
   * micro:bits and those of changed brains start anew.
   */
  private async refreshFromExternalManifest(): Promise<void> {
    const { changed, removed } = await this.host.reconcileBrainsFromStore();
    for (const brainId of changed) {
      this.brainEdits.replaceFromOutside(brainId, this.host.getCachedBrain(brainId) as BrainDef);
    }
    for (const brainId of removed) {
      this.brainEdits.forget(brainId);
    }
    for (const brainId of [...changed, ...removed]) {
      this.forgetRuntimeFaults(brainId);
    }
    await this.restoreBrainList(this.activeProjectId(), changed);
  }

  /**
   * Read one of a project's app-data records. Returns undefined when
   * the record is absent and when the store could not serve it, so a store
   * that cannot be read restores the same state an empty store does. The
   * failure the host recorded for the load is what withholds the writes.
   *
   * @param key - App-data key to read.
   * @param projectId - The project the record belongs to.
   */
  private async readAppData(key: string, projectId: string): Promise<string | undefined> {
    try {
      return await this.host.projectManager.loadAppData(key, projectId);
    } catch (error) {
      logger.warn(`Failed to read project app data "${key}":`, error);
      return undefined;
    }
  }

  /**
   * Restores the brain list and the micro:bits of the project `projectId`, the
   * open one, from its stored list as {@link completeBrainList} completes it,
   * and stores what that changed. Runs after the host loads its brain cache. A
   * micro:bit held already runs on, unless its brain is one of `changedBrainIds`.
   */
  private async restoreBrainList(projectId: string, changedBrainIds: readonly string[] = []): Promise<void> {
    const stored = parseBrainList(await this.readAppData(BRAIN_LIST_KEY, projectId));
    const brains = completeBrainList(stored.brains, this.host.getCachedBrainKeys(), projectId);
    this._brainIds = brains.map(({ id }) => id);
    const instances = this.simulator.setInstances(
      brains.flatMap(({ id: brainId, microbits }) => microbits.map((microbit) => ({ ...microbit, brainId })))
    );
    this._brainListProjectId = projectId;
    this.settleMicrobitView();
    for (const { id, brainId, flashState } of instances) {
      if (flashState.status === "empty" || changedBrainIds.includes(brainId)) {
        this.runBrainOn(id, brainId);
      }
    }
    this.boardControls.update(this._brainIds);
    this.rebuildBrains();
    this.notifyBrainsChanged();
    if (JSON.stringify(stored) !== JSON.stringify(this.brainListSnapshot())) {
      await this.persistBrainList();
    }
  }

  /** Rebuilds the derived brain-list snapshot from the host's brain cache. Names are read live from the defs. */
  private rebuildBrains(): void {
    this._brains = this._brainIds.map((id) => ({ id, name: this.host.getCachedBrain(id)?.name() ?? "" }));
  }

  /** The brains in order, each with its micro:bits, as the project stores them. */
  private brainListSnapshot(): MicrobitSimAppChunk {
    const instances = this.simulator.getInstances();
    return {
      brains: this._brainIds.map((id) => ({
        id,
        microbits: instances.filter(({ brainId }) => brainId === id).map(({ id, color }) => ({ id, color })),
      })),
    };
  }

  /**
   * Stores the brains and their micro:bits with the project they belong to.
   * Never rejects: what a failed write leaves out, the next load completes.
   * Stores nothing while they belong to none, and nothing while the load hit a
   * stored record the store could not serve: the list is then empty and would
   * replace the saved one.
   */
  private async persistBrainList(): Promise<void> {
    if (this._brainListProjectId === undefined || this.host.projectRecordFailure) {
      return;
    }
    try {
      await this.projectManager.saveAppData(
        BRAIN_LIST_KEY,
        JSON.stringify(this.brainListSnapshot()),
        this._brainListProjectId
      );
    } catch (error) {
      logger.error("[microbit-sim] saving the brain list failed", error);
    }
  }

  private notifyBrainsChanged(): void {
    for (const listener of this._brainsListeners) {
      listener();
    }
  }
}
