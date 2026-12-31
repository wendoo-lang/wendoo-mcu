/** The parts of Radix's menus and dialogs that `test-only-popups` puts in their place. */

import {
  type ComponentProps,
  cloneElement,
  createContext,
  createElement,
  type ReactElement,
  type ReactNode,
  type RefObject,
  useContext,
  useRef,
} from "react";

type CloseListener = (event: Event) => void;

const Popup = createContext<{
  readonly trigger: { current: HTMLElement | null };
  readonly onClose: { current: CloseListener | undefined };
} | null>(null);

export function Root({ children }: { children?: ReactNode }) {
  const trigger = useRef<HTMLElement | null>(null);
  const onClose = useRef<CloseListener | undefined>(undefined);
  return createElement(Popup.Provider, { value: { trigger, onClose } }, children);
}

/** The button that is its child, whose own ref stays. */
export function Trigger({ children }: { children: ReactElement<{ ref?: RefObject<HTMLElement | null> }> }) {
  const { trigger } = useContext(Popup)!;
  const { ref } = children.props;
  const setBoth = (button: HTMLElement | null) => {
    trigger.current = button;
    if (ref) {
      ref.current = button;
    }
  };
  return cloneElement(children, { ref: setBoth as never });
}

interface ContentProps extends ComponentProps<"div"> {
  onCloseAutoFocus?: CloseListener;
  align?: string;
  sideOffset?: number;
  collisionPadding?: number;
}

export function Content({ onCloseAutoFocus, align, sideOffset, collisionPadding, ...props }: ContentProps) {
  useContext(Popup)!.onClose.current = onCloseAutoFocus;
  return createElement("div", { "data-popup": "", ...props });
}

export function Item({
  disabled,
  onClick,
  asChild,
  ...props
}: ComponentProps<"div"> & { disabled?: boolean; asChild?: boolean }) {
  const { trigger, onClose } = useContext(Popup)!;
  if (asChild) {
    return props.children;
  }
  return createElement("div", {
    role: "menuitem",
    ...props,
    "aria-disabled": disabled ?? props["aria-disabled"],
    onClick: (event) => {
      if (!disabled) {
        onClick?.(event);
        onClose.current?.(new Event("close"));
        trigger.current?.focus();
      }
    },
  });
}

export const Portal = ({ children }: { children?: ReactNode }) => children;
export const Separator = "hr";
export const Overlay = () => null;
export const Title = "h2";
export const Close = () => null;
export const Description = "p";
export const [Anchor, Group, Sub, SubTrigger, SubContent, CheckboxItem, ItemIndicator, RadioGroup, RadioItem, Label] =
  new Array<"div">(10).fill("div");
