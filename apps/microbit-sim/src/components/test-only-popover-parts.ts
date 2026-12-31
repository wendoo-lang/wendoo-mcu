/**
 * The parts of Radix's pop-overs that `test-only-popups` puts in their place. As
 * Radix does, they close on Escape and on a press outside, both heard at the
 * document, and tell their content as it is about to take the keyboard and once
 * it has gone.
 */

import {
  type ComponentProps,
  cloneElement,
  createContext,
  createElement,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
} from "react";

const Popover = createContext<{
  readonly isOpen: boolean;
  readonly setOpen: (isOpen: boolean) => void;
  readonly trigger: { current: HTMLElement | null };
}>({ isOpen: false, setOpen: () => {}, trigger: { current: null } });

export function Root({
  children,
  open,
  onOpenChange,
}: {
  children?: ReactNode;
  open: boolean;
  onOpenChange: (isOpen: boolean) => void;
}) {
  const trigger = useRef<HTMLElement | null>(null);
  return createElement(Popover.Provider, { value: { isOpen: open, setOpen: onOpenChange, trigger } }, children);
}

/** The button that is its child, whose own handler comes first and can keep the pop-over as it is. */
export function Trigger({ children }: { children: ReactElement<ComponentProps<"button">> }) {
  const { isOpen, setOpen, trigger } = useContext(Popover);
  return cloneElement(children, {
    ref: trigger as never,
    onClick: (event: MouseEvent<HTMLButtonElement>) => {
      children.props.onClick?.(event);
      if (!event.defaultPrevented) {
        setOpen(!isOpen);
      }
    },
  });
}

interface ContentProps extends ComponentProps<"div"> {
  onOpenAutoFocus?: (event: Event) => void;
  onCloseAutoFocus?: (event: Event) => void;
  side?: string;
  align?: string;
  alignOffset?: number;
  sideOffset?: number;
  collisionPadding?: number;
}

export function Content(props: ContentProps) {
  return useContext(Popover).isOpen ? createElement(OpenContent, props) : null;
}

function OpenContent({
  onOpenAutoFocus,
  onCloseAutoFocus,
  side,
  align,
  alignOffset,
  sideOffset,
  collisionPadding,
  ref,
  ...props
}: ContentProps) {
  const { setOpen, trigger } = useContext(Popover);
  const content = useRef<HTMLDivElement | null>(null);
  const latest = useRef({ onOpenAutoFocus, onCloseAutoFocus, setOpen });
  latest.current = { onOpenAutoFocus, onCloseAutoFocus, setOpen };
  useEffect(() => {
    const opening = new Event("open", { cancelable: true });
    latest.current.onOpenAutoFocus?.(opening);
    if (!opening.defaultPrevented) {
      content.current?.focus();
    }
    const closeByKey = ({ key }: KeyboardEvent) => {
      if (key === "Escape") {
        latest.current.setOpen(false);
      }
    };
    const closeByPress = ({ target }: Event) => {
      if (![content.current, trigger.current].some((node) => node?.contains(target as Node))) {
        latest.current.setOpen(false);
      }
    };
    document.addEventListener("keydown", closeByKey, true);
    document.addEventListener("pointerdown", closeByPress, true);
    return () => {
      document.removeEventListener("keydown", closeByKey, true);
      document.removeEventListener("pointerdown", closeByPress, true);
      latest.current.onCloseAutoFocus?.(new Event("close", { cancelable: true }));
    };
  }, [trigger]);
  const setBoth = (node: HTMLDivElement | null) => {
    content.current = node;
    if (ref && typeof ref === "object") {
      ref.current = node;
    }
  };
  return createElement("div", { "data-popup": "", ...props, ref: setBoth });
}

export const Portal = ({ children }: { children?: ReactNode }) => children;
export const Anchor = "div";
