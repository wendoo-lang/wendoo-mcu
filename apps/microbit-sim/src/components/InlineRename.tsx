import { Check, Pencil } from "lucide-react";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { NameField } from "./NameField";

interface InlineRenameProps {
  value: string;
  /** Describes the renamed thing for aria-labels, e.g. "project name". */
  ariaLabel: string;
  onRename: (name: string) => Promise<unknown>;
}

const kButtonClasses =
  "inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-foreground/10";

/**
 * The page's main heading as a name that can be edited in place. Shows the value
 * with a pencil button, which turns it into a {@link NameField} with a check to
 * save. The pencil takes the keyboard back from a save or a cancel by key.
 */
export function InlineRename({ value, ariaLabel, onRename }: InlineRenameProps) {
  const [editing, setEditing] = useState(false);
  const pencilRef = useRef<HTMLButtonElement>(null);

  if (!editing) {
    return (
      <div className="flex min-w-0 items-center">
        <h1 className="min-w-0 truncate text-[1.0625rem] font-semibold">{value}</h1>
        <button
          ref={pencilRef}
          type="button"
          data-testid="inline-rename-edit"
          aria-label={`Edit ${ariaLabel}`}
          title={`Edit ${ariaLabel}`}
          className={`${kButtonClasses} text-muted-foreground hover:text-foreground`}
          onClick={() => setEditing(true)}
        >
          <Pencil className="size-5" aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <NameField
      value={value}
      label={ariaLabel}
      className="w-64 text-[1.0625rem]"
      onRename={onRename}
      onClose={(isLeft) => {
        if (isLeft) {
          setEditing(false);
          return;
        }
        flushSync(() => setEditing(false));
        pencilRef.current?.focus();
      }}
    >
      <button
        type="submit"
        data-testid="inline-rename-save"
        aria-label={`Save ${ariaLabel}`}
        title={`Save ${ariaLabel}`}
        className={`${kButtonClasses} text-success`}
        onMouseDown={(event) => event.preventDefault()}
      >
        <Check className="size-5" aria-hidden="true" />
      </button>
    </NameField>
  );
}
