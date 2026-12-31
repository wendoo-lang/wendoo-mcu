import { type AssistantNews, newsDot, newsInWords } from "@wendoo/assistant-panel";
import { ChevronDown, ChevronUp } from "lucide-react";
import { type RefObject, useLayoutEffect, useRef } from "react";
import type { AssistantSize } from "@/services/microbit-sim-environment-store";

/** What a press does at each size: the size it turns to, and what that is called. */
const kSteps: Readonly<Record<AssistantSize, { readonly to: AssistantSize; readonly label: string }>> = {
  folded: { to: "open", label: "Open the conversation" },
  open: { to: "full", label: "More room for the conversation" },
  full: { to: "folded", label: "Fold the conversation" },
};

interface AssistantSizeArrowProps {
  size: AssistantSize;
  /** Whether there is a `full` size to step to. */
  hasFullSize: boolean;
  onSizeChange: (size: AssistantSize) => void;
  /** What a dot on it tells of. */
  news: AssistantNews | undefined;
  /**
   * Whether the arrow was pressed and has the keyboard as the size changes. Keep
   * the ref where it outlasts the arrow, which can be mounted anew in another place.
   */
  wasPressedRef: RefObject<boolean>;
}

/** The arrow that steps the assistant's panel through its sizes: folded, open, `full` where there is one, and folded again. */
export function AssistantSizeArrow({ size, hasFullSize, onSizeChange, news, wasPressedRef }: AssistantSizeArrowProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a change of size is what the keyboard is taken for.
  useLayoutEffect(() => {
    if (wasPressedRef.current) {
      buttonRef.current?.focus({ preventScroll: true });
    }
    wasPressedRef.current = false;
  }, [size, wasPressedRef]);
  const { to, label } = kSteps[size === "open" && !hasFullSize ? "full" : size];
  const Arrow = to === "folded" ? ChevronDown : ChevronUp;
  return (
    <button
      ref={buttonRef}
      type="button"
      aria-label={news ? `${label}, assistant ${newsInWords(news)}` : label}
      title={label}
      data-testid="assistant-size-arrow"
      data-steps-to={to}
      onClick={() => {
        wasPressedRef.current = true;
        onSizeChange(to);
      }}
      className="relative flex size-10 shrink-0 cursor-pointer items-center justify-center self-center rounded-[0.625rem] text-band-muted hover:text-foreground"
    >
      <Arrow className="size-5" aria-hidden="true" />
      {news && (
        <span className="absolute top-1.25 right-1.25 [--color-brain-accent:var(--color-primary)]">
          {newsDot(news)}
        </span>
      )}
    </button>
  );
}
