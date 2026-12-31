import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@wendoo/ui";
import { Download, Ellipsis, Pencil, Trash2 } from "lucide-react";
import { type Ref, useRef } from "react";
import type { BrainDeploy } from "@/services/brain-deploy";
import type { BrainRecord } from "@/services/microbit-sim-environment-store";
import { kMenuClasses, kMenuDestructiveItemClasses, kMenuItemClasses, kMenuSeparatorClasses } from "../menu-classes";
import { RoundIconButton } from "./RoundIconButton";
import { useDeployAction } from "./use-deploy-action";

interface BrainMenuProps {
  brain: BrainRecord;
  deploy: BrainDeploy;
  /** Whether it begins with the entry that flashes the brain, or downloads it for a micro:bit. */
  hasDeployEntry: boolean;
  /** Asked for a field to rename the brain in. The menu is closed by then, and its button has the keyboard. */
  onRename: () => void;
  /** Asked to delete the brain, as `onRename` is. */
  onDelete: () => void;
  /** The button of the menu. */
  ref?: Ref<HTMLButtonElement>;
}

/** The "..." button of a brain in the view of all, and its menu. */
export function BrainMenu({ brain, deploy, hasDeployEntry, onRename, onDelete, ref }: BrainMenuProps) {
  const { id, name } = brain;
  const {
    icon: DeployIcon,
    iconClasses,
    text,
    isUnavailable,
    run: runDeploy,
  } = useDeployAction(deploy, brain, "toast");
  const afterCloseRef = useRef<(() => void) | undefined>(undefined);
  const exports = [
    { testId: "brain-download", label: "Export .hex", run: () => deploy.downloadHex(id) },
    { testId: "brain-download-program", label: "Export .mcprogram", run: () => deploy.downloadProgram(id) },
    { testId: "brain-download-source", label: "Export .brain", run: () => void deploy.downloadSource(id) },
  ];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <RoundIconButton ref={ref} icon={Ellipsis} label={`More for the brain ${name}`} data-testid="brain-actions" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        collisionPadding={8}
        className={kMenuClasses}
        onCloseAutoFocus={() => {
          afterCloseRef.current?.();
          afterCloseRef.current = undefined;
        }}
      >
        {hasDeployEntry && (
          <>
            <DropdownMenuItem
              data-testid="brain-deploy"
              aria-disabled={isUnavailable}
              className={`${kMenuItemClasses} aria-disabled:opacity-60`}
              onClick={runDeploy}
            >
              <DeployIcon aria-hidden="true" className={iconClasses} />
              {text}
            </DropdownMenuItem>
            <DropdownMenuSeparator className={kMenuSeparatorClasses} />
          </>
        )}
        <DropdownMenuItem
          data-testid="brain-rename"
          className={kMenuItemClasses}
          onClick={() => {
            afterCloseRef.current = onRename;
          }}
        >
          <Pencil aria-hidden="true" />
          Rename
        </DropdownMenuItem>
        <DropdownMenuSeparator className={kMenuSeparatorClasses} />
        {exports.map(({ testId, label, run }) => (
          <DropdownMenuItem key={testId} data-testid={testId} className={kMenuItemClasses} onClick={run}>
            <Download aria-hidden="true" />
            {label}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator className={kMenuSeparatorClasses} />
        <DropdownMenuItem
          data-testid="brain-remove"
          className={kMenuDestructiveItemClasses}
          onClick={() => {
            afterCloseRef.current = onDelete;
          }}
        >
          <Trash2 aria-hidden="true" />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
