import { BrainCodeBlock } from "@wendoo/docs";
import { memo, useSyncExternalStore } from "react";
import type { HomeBenchState } from "@/hooks/use-home-bench";
import { type BenchRule, HomeBench } from "@/services/home-bench";

/** The tiles of a rule, as a picture that takes neither the pointer nor the keyboard. */
const RuleTiles = memo(function RuleTiles({ rule }: { rule: BenchRule }) {
  return (
    <div inert className="-mt-3 -mb-3.75">
      <BrainCodeBlock content={JSON.stringify([rule.stored])} meta="noframe" standalone firstLineNumber={rule.number} />
    </div>
  );
});

/** A rule of the bench's brain in its tiles, with a ring around it while its input is or was just down. */
export function BenchRuleRow({ rule, bench }: { rule: BenchRule; bench: HomeBenchState }) {
  const running = bench instanceof HomeBench ? bench : undefined;
  const isLit = useSyncExternalStore(running?.subscribe ?? (() => () => {}), () => running?.isLit(rule) ?? false);
  return (
    <div
      data-lit={isLit}
      className={`flow-root w-fit [--color-brain-rule-from:var(--color-band-rule)] [--color-brain-rule-to:var(--color-band-rule)] max-w-full rounded-lg ring-3 transition-shadow duration-150 ${isLit ? "ring-primary" : "ring-transparent"}`}
    >
      <RuleTiles rule={rule} />
    </div>
  );
}
