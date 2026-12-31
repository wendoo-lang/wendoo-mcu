import { type Assistant, AssistantProvidersButton } from "@wendoo/assistant-panel";
import { DocMarkdown, useDocsSidebar } from "@wendoo/docs";
import { Plus } from "lucide-react";
import { useId, useRef } from "react";
import { useHomeBench } from "@/hooks/use-home-bench";
import { readBenchProgram } from "@/services/home-bench";
import { starterDocument } from "@/services/starter-project";
import { BenchBoard } from "./BenchBoard";
import { BenchRuleRow } from "./BenchRuleRow";

const kProgram = readBenchProgram(starterDocument);

const LINK_LOOK =
  "cursor-pointer rounded-sm text-band-foreground underline underline-offset-4 decoration-1 hover:decoration-2";
/** A link in a line of text. Under a finger the area to tap grows around it, so that the line keeps its height. */
const TEXT_LINK_CLASSES = `relative whitespace-nowrap pointer-coarse:min-h-0 pointer-coarse:min-w-0 pointer-coarse:before:absolute pointer-coarse:before:-inset-x-1 pointer-coarse:before:-inset-y-2 ${LINK_LOOK}`;

interface HomeBandProps {
  assistant: Assistant;
  onCreate: () => void;
  /** Whether a project is being opened. The actions then take no pointer and no keyboard. */
  isBusy: boolean;
  /** Whether the projects under the band have loaded, which its micro:bit waits for. */
  isPageReady: boolean;
}

/**
 * The band at the top of the home screen: what the app is, a micro:bit to press
 * beside the rules it runs, and the ways on. Where it is narrow, the micro:bit
 * and the ways on come before the text.
 */
export function HomeBand({ assistant, onCreate, isBusy, isPageReady }: HomeBandProps) {
  const { open: openDocs, navigateToEntry } = useDocsSidebar();
  const boardRef = useRef<HTMLDivElement>(null);
  const bench = useHomeBench(kProgram, isPageReady, boardRef);
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className="overflow-hidden bg-band bg-[linear-gradient(var(--color-band-grid)_1px,transparent_1px),linear-gradient(90deg,var(--color-band-grid)_1px,transparent_1px)] bg-size-[40px_40px] bg-position-[center_top] text-band-foreground"
    >
      <div className="mx-auto grid w-full max-w-[77.5rem] grid-cols-[minmax(0,1fr)] gap-6.5 px-6 pt-7 pb-9 [grid-template-areas:'title'_'board'_'text'] beside:grid-cols-2 beside:grid-rows-[auto_1fr] beside:gap-x-10 beside:min-[77.5rem]:gap-x-16 beside:gap-y-4.5 beside:pt-14 beside:pb-12 beside:[grid-template-areas:'title_board'_'text_board'] low:gap-x-8 low:gap-y-4 low:pt-5 low:pb-6">
        <h2
          id={titleId}
          className="text-[clamp(2rem,8.8vw,3rem)] leading-[1.06] font-bold tracking-[-0.02em] text-balance [grid-area:title] beside:text-[clamp(2.125rem,4.2vw,3.25rem)] low:text-[clamp(1.75rem,4.2vw,2.5rem)]"
        >
          Program a micro:bit with tiles
        </h2>
        <div
          inert={isBusy}
          className={`flex min-w-0 flex-col gap-6 [grid-area:text] low:gap-4 ${isBusy ? "opacity-60" : ""}`}
        >
          <p className="max-w-135 text-lg leading-[1.55] text-pretty text-band-muted low:text-base">
            Build its brain from rules instead of typing code, or ask the{" "}
            <AssistantProvidersButton
              assistant={assistant}
              renderGuide={(markdown) => <DocMarkdown>{markdown}</DocMarkdown>}
              aria-label="AI assistant: set up or change its provider"
              className={TEXT_LINK_CLASSES}
            >
              AI assistant
            </AssistantProvidersButton>{" "}
            to write them. Try it here, then flash it to a real one.
          </p>
          {/* In a narrower window a rule takes two lines, and the ways on come before the rules. */}
          <div className="flex flex-col gap-3 max-[64rem]:order-1">
            <p className="font-semibold">This micro:bit runs two rules:</p>
            {kProgram.rules.map((rule) => (
              <BenchRuleRow key={rule.number} rule={rule} bench={bench} />
            ))}
          </div>
          <div className="order-first flex flex-wrap items-center gap-x-6.5 gap-y-3 beside:order-0 low:order-first">
            <button
              type="button"
              onClick={onCreate}
              className="flex min-h-12.5 cursor-pointer items-center gap-2 rounded-full bg-primary pr-6 pl-4.5 text-[1.0625rem] font-semibold text-primary-foreground transition-colors hover:bg-primary/85"
            >
              <Plus className="size-5" aria-hidden="true" />
              New project
            </button>
            <button
              type="button"
              onClick={() => {
                openDocs();
                navigateToEntry("concepts", "about");
              }}
              className={`py-2.5 text-[1.0625rem] font-medium ${LINK_LOOK}`}
            >
              How it works
            </button>
          </div>
        </div>
        <div className="min-w-0 [grid-area:board] low:mx-auto low:w-full low:max-w-[calc((100dvh-9.5rem)*1.226)]">
          <div ref={boardRef}>
            <BenchBoard bench={bench} />
          </div>
        </div>
      </div>
    </section>
  );
}
