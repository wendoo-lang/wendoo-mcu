import { Check, Pencil } from "lucide-react";
import { useEffect, useRef, useState } from "react";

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
 * with a pencil button; click to edit, Enter or the check to save, Escape or
 * blur to cancel. The pencil takes the keyboard back from a save or a cancel by key.
 */
export function InlineRename({ value, ariaLabel, onRename }: InlineRenameProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);
  const pencilRef = useRef<HTMLButtonElement>(null);
  const returnsKeyboardRef = useRef(false);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    } else if (returnsKeyboardRef.current) {
      returnsKeyboardRef.current = false;
      pencilRef.current?.focus();
    }
  }, [editing]);

  function startEditing(): void {
    setDraft(value);
    setEditing(true);
  }

  function stopEditing(): void {
    returnsKeyboardRef.current = true;
    setEditing(false);
  }

  async function commit(): Promise<void> {
    const name = draft.trim();
    stopEditing();
    if (name && name !== value) {
      await onRename(name);
    }
  }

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
          onClick={startEditing}
        >
          <Pencil className="size-5" aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 items-center">
      <input
        ref={inputRef}
        data-testid="inline-rename-input"
        aria-label={ariaLabel}
        className="h-11 w-64 min-w-0 rounded-lg border border-input bg-background px-2.5 text-[1.0625rem] font-semibold text-foreground"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            void commit();
          } else if (event.key === "Escape") {
            stopEditing();
          }
        }}
        onBlur={() => setEditing(false)}
      />
      <button
        type="button"
        data-testid="inline-rename-save"
        aria-label={`Save ${ariaLabel}`}
        title={`Save ${ariaLabel}`}
        className={`${kButtonClasses} text-success`}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => void commit()}
      >
        <Check className="size-5" aria-hidden="true" />
      </button>
    </div>
  );
}
