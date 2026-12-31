import { AssistantGlyph, type AssistantNews, newsDot, newsInWords } from "@wendoo/assistant-panel";
import { staticAssetUrl } from "@wendoo/ui";
import type { ReactNode } from "react";
import type { PhoneTab } from "@/services/microbit-sim-environment-store";
import { MicrobitGlyph } from "./MicrobitGlyph";

const kTabs: readonly { readonly tab: PhoneTab; readonly label: string; readonly icon: ReactNode }[] = [
  { tab: "microbit", label: "micro:bit", icon: <MicrobitGlyph /> },
  {
    tab: "brain",
    label: "Brain",
    icon: <img src={staticAssetUrl("assets/brain/icons/brain2.svg")} alt="" className="size-5.5" />,
  },
  { tab: "assistant", label: "Assistant", icon: <AssistantGlyph /> },
];

interface PhoneTabsProps {
  tab: PhoneTab;
  onTabChange: (tab: PhoneTab) => void;
  /** What a dot on Assistant tells of. */
  news: AssistantNews | undefined;
}

/** The three parts of the view of one to choose from on a phone: a bar at the bottom, or in a low window a part of the rail at the left. */
export function PhoneTabs({ tab: shown, onTabChange, news }: PhoneTabsProps) {
  return (
    <nav
      aria-label="Views"
      className="flex shrink-0 phone:order-last phone:gap-1.5 phone:px-2.5 phone:pt-1.5 phone:pb-2 sideways:col-start-1 sideways:row-start-2 sideways:min-h-0 sideways:flex-col sideways:items-center sideways:gap-0.75"
    >
      {kTabs.map(({ tab, label, icon }) => {
        const tabNews = tab === "assistant" ? news : undefined;
        return (
          <button
            key={tab}
            type="button"
            data-testid="phone-tab"
            data-tab={tab}
            aria-pressed={tab === shown}
            aria-label={tabNews && `${label}, ${newsInWords(tabNews)}`}
            onClick={() => onTabChange(tab)}
            className="relative flex min-w-0 cursor-pointer flex-col items-center justify-center gap-0.75 rounded-[0.875rem] font-medium aria-pressed:bg-muted phone:h-13.5 phone:flex-1 phone:text-[0.8125rem] sideways:h-14 sideways:w-18 sideways:text-xs [&_svg]:size-5"
          >
            {icon}
            {label}
            {tabNews && (
              <span className="absolute top-1.75 left-[calc(50%+0.625rem)] rounded-full ring-2 ring-background [--color-brain-accent:var(--color-primary)]">
                {newsDot(tabNews)}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
