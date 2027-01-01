import type { UnstableDependency } from "@wendoo/app-host";
import { useDocsSidebar } from "@wendoo/docs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  downloadTextFile,
  toast,
} from "@wendoo/ui";
import {
  ArrowUpRight,
  Blocks,
  Download,
  Globe,
  Info,
  type LucideIcon,
  Menu,
  Plug,
  SlidersHorizontal,
  Upload,
} from "lucide-react";
import { type ComponentType, type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import type { ProjectActions } from "@/hooks/use-project-actions";
import { fileStemOf } from "@/services/file-names";
import { ConfirmDialog } from "../ConfirmDialog";
import { GithubIcon } from "../GithubIcon";
import { kMenuClasses, kMenuItemClasses, kMenuSeparatorClasses } from "../menu-classes";
import { SettingsDialog } from "../SettingsDialog";
import { BridgeDialog, BridgeStateMark } from "./BridgeDialog";
import { LibrariesDialog } from "./LibrariesDialog";
import { RoundIconButton } from "./RoundIconButton";

type OpenDialog = "none" | "bridge" | "settings";

interface MenuEntryProps {
  testId: string;
  icon: LucideIcon;
  label: string;
  isDisabled?: boolean;
  /** What stands at the end of the entry. */
  children?: ReactNode;
  run: () => void;
}

function MenuEntry({ testId, icon: Icon, label, isDisabled, children, run }: MenuEntryProps) {
  return (
    <DropdownMenuItem data-testid={testId} disabled={isDisabled} className={kMenuItemClasses} onClick={run}>
      <Icon aria-hidden="true" />
      <span className="flex-1">{label}</span>
      {children}
    </DropdownMenuItem>
  );
}

interface MenuLinkProps {
  testId: string;
  icon: ComponentType;
  label: string;
  href: string;
}

/** An entry that opens a page of its own. */
function MenuLink({ testId, icon: Icon, label, href }: MenuLinkProps) {
  return (
    <DropdownMenuItem asChild className={kMenuItemClasses}>
      <a data-testid={testId} href={href} target="_blank" rel="noopener noreferrer">
        <Icon />
        <span className="flex-1">{label}</span>
        <ArrowUpRight aria-hidden="true" className="text-muted-foreground" />
      </a>
    </DropdownMenuItem>
  );
}

const separator = <DropdownMenuSeparator className={kMenuSeparatorClasses} />;

interface ProjectMenuProps {
  projectActions: ProjectActions;
  /** Whether the menu has the entry for the libraries, which the header has a button for where it does not. */
  hasLibraries: boolean;
  /** The header's button for the libraries, which takes the keyboard as their dialog closes. Empty where there is none. */
  librariesButtonRef: RefObject<HTMLButtonElement | null>;
  isLibrariesOpen: boolean;
  onLibrariesOpenChange: (isOpen: boolean) => void;
}

/**
 * The menu of the open project, at the end of its header, with the dialogs its
 * entries open. The dialog of the libraries is here also where the menu has no
 * entry for it. What the app's mode leaves out of it is said by the store's `chrome`.
 */
export function ProjectMenu({
  projectActions,
  hasLibraries,
  librariesButtonRef,
  isLibrariesOpen,
  onLibrariesOpenChange,
}: ProjectMenuProps) {
  const store = useMicrobitSimEnvironment();
  const { chrome } = store;
  const [dialog, setDialog] = useState<OpenDialog>("none");
  const [unstableExportDependencies, setUnstableExportDependencies] = useState<readonly UnstableDependency[] | null>(
    null
  );
  const { open: openDocs, navigateToEntry } = useDocsSidebar();
  const buttonRef = useRef<HTMLButtonElement>(null);

  // The entry a dialog was opened from is gone as the dialog closes, so the menu's button takes the keyboard,
  // or the libraries' own.
  const isDialogOpen = isLibrariesOpen || dialog !== "none" || unstableExportDependencies !== null;
  useEffect(() => {
    if (!isDialogOpen) {
      return;
    }
    return () => {
      setTimeout(() => {
        if (document.activeElement === document.body) {
          const librariesButton = isLibrariesOpen ? librariesButtonRef.current : null;
          (librariesButton ?? buttonRef.current)?.focus();
        }
      });
    };
  }, [isDialogOpen, isLibrariesOpen, librariesButtonRef]);

  const performExport = async () => {
    try {
      const content = await store.exportProject();
      downloadTextFile(content, `${fileStemOf(store.getActiveProjectName(), "project")}.wendoo`);
    } catch {
      toast.error("Export failed");
    }
  };

  const handleExport = async () => {
    const unstable = await store.host.collectUnstableProjectDependencies();
    if (unstable.length > 0) {
      setUnstableExportDependencies(unstable);
      return;
    }
    await performExport();
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <RoundIconButton ref={buttonRef} icon={Menu} label="Project menu" data-testid="project-menu-button" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" collisionPadding={8} className={`${kMenuClasses} w-72`}>
          {hasLibraries && (
            <>
              <MenuEntry
                testId="libraries-item"
                icon={Blocks}
                label="Libraries"
                run={() => onLibrariesOpenChange(true)}
              />
              {separator}
            </>
          )}
          {chrome.showProjectFiles && (
            <>
              <MenuEntry
                testId="import-project-item"
                icon={Upload}
                label="Import project"
                isDisabled={projectActions.isChanging}
                run={projectActions.importProject}
              />
              <MenuEntry
                testId="export-project-item"
                icon={Download}
                label="Export project"
                run={() => void handleExport()}
              />
            </>
          )}
          <MenuEntry
            testId="import-brain-item"
            icon={Upload}
            label="Import brain"
            isDisabled={store.host.projectRecordFailure !== undefined}
            run={projectActions.importBrain}
          />
          {separator}
          {chrome.showBridge && (
            <MenuEntry testId="bridge-item" icon={Plug} label="VS Code Bridge" run={() => setDialog("bridge")}>
              <BridgeStateMark />
            </MenuEntry>
          )}
          {chrome.showSettings && (
            <MenuEntry
              testId="settings-item"
              icon={SlidersHorizontal}
              label="Settings"
              run={() => setDialog("settings")}
            />
          )}
          {(chrome.showBridge || chrome.showSettings) && separator}
          <MenuEntry
            testId="about-item"
            icon={Info}
            label="About"
            run={() => {
              openDocs();
              navigateToEntry("concepts", "about");
            }}
          />
          <MenuLink testId="homepage-link" icon={Globe} label="Wendoo Homepage" href="https://wendoo-lang.org" />
          <MenuLink
            testId="github-link"
            icon={GithubIcon}
            label="Wendoo Github"
            href="https://github.com/wendoo-lang/wendoo-lang"
          />
        </DropdownMenuContent>
      </DropdownMenu>
      <LibrariesDialog isOpen={isLibrariesOpen} onOpenChange={onLibrariesOpenChange} />
      {dialog === "bridge" && <BridgeDialog onClose={() => setDialog("none")} />}
      {dialog === "settings" && <SettingsDialog onClose={() => setDialog("none")} />}
      {unstableExportDependencies !== null && (
        <ConfirmDialog
          title="Export with unstable dependencies?"
          message={
            "This project depends on libraries that are not stable for consumers: " +
            `${unstableExportDependencies
              .map((dependency) => `${dependency.coordinate} (${dependency.code})`)
              .join(", ")}. ` +
            "The exported project may not work, or may not keep working, for anyone else."
          }
          confirmLabel="Export anyway"
          onConfirm={performExport}
          onClose={() => setUnstableExportDependencies(null)}
        />
      )}
    </>
  );
}
