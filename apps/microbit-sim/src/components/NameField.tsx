import { type ReactNode, useEffect, useRef, useState } from "react";

interface NameFieldProps {
  /** The name as it is. */
  value: string;
  /** Its accessible name. */
  label: string;
  /** The look of the field. */
  className: string;
  /** Hears of a changed name that is not empty. */
  onRename: (name: string) => Promise<unknown>;
  /** The field is done, by a save or not. `isLeft` says that the keyboard has gone elsewhere already. */
  onClose: (isLeft: boolean) => void;
  /** What stands after the field, such as a submit button that saves as Enter does. */
  children?: ReactNode;
}

/**
 * A field in the place of a name, to change it. It takes the keyboard, with the
 * whole name selected. Enter saves; Escape and leaving it do not.
 */
export function NameField({ value, label, className, onRename, onClose, children }: NameFieldProps) {
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);
  const save = () => {
    const name = draft.trim();
    onClose(false);
    if (name && name !== value) {
      void onRename(name);
    }
  };
  return (
    <form
      className="flex min-w-0 grow items-center"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <input
        ref={inputRef}
        data-testid="name-field"
        aria-label={label}
        className={`h-11 min-w-0 rounded-lg border border-input bg-background px-2.5 font-semibold text-foreground ${className}`}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            onClose(false);
          }
        }}
        onBlur={() => onClose(true)}
      />
      {children}
    </form>
  );
}
