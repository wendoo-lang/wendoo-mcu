import type { BrainDeploy } from "@/services/brain-deploy";
import type { BrainRecord } from "@/services/microbit-sim-environment-store";
import { type DeployAction, useDeployAction } from "./use-deploy-action";

/** What the button shows: its icon and its word, one of them, or the icon only where the project screen is wide. */
type DeployButtonLook = "both" | "icon" | "word-first";

/** The least width of each look has room for everything a flash shows, so that the button keeps it throughout. */
const kLookClasses: Readonly<Record<DeployButtonLook, { button: string; icon: string }>> = {
  both: { button: "min-w-28 pr-4 pl-3", icon: "" },
  icon: { button: "w-10", icon: "" },
  "word-first": {
    button: "min-w-22 px-2.5 @min-[1100px]/project:min-w-28 @min-[1100px]/project:pr-4 @min-[1100px]/project:pl-3",
    icon: "hidden @min-[1100px]/project:block",
  },
};

const kGreen = "bg-primary text-primary-foreground";
const kDark = "bg-band-shade text-band-foreground";
const kPhaseClasses: Readonly<Record<DeployAction["phase"], string>> = {
  ready: `${kGreen} hover:bg-primary/85`,
  waiting: kGreen,
  working: kDark,
  done: kDark,
  blocked: "bg-flash-blocked text-flash-blocked-foreground",
};

interface DeployButtonProps {
  deploy: BrainDeploy;
  brain: BrainRecord;
  look: DeployButtonLook;
}

/**
 * The button that takes `brain` toward a real micro:bit, as {@link useDeployAction}
 * says. It fills up as the brain is flashed, and has one width through all of it.
 */
export function DeployButton({ deploy, brain, look }: DeployButtonProps) {
  const {
    icon: Icon,
    iconClasses,
    text,
    percentage,
    label,
    news,
    phase,
    isUnavailable,
    run,
  } = useDeployAction(deploy, brain, "button");
  const classes = kLookClasses[look];
  return (
    <>
      <button
        type="button"
        data-testid="deploy-button"
        data-phase={phase}
        aria-label={label}
        title={label}
        // Not `disabled`, which would drop the keyboard while a brain is flashed, and the press that asks why.
        aria-disabled={isUnavailable}
        onClick={run}
        className={`relative inline-flex min-h-10 shrink-0 pointer-coarse:min-h-11 cursor-pointer items-center justify-center gap-1.5 overflow-hidden rounded-full text-[0.9375rem] font-semibold whitespace-nowrap transition-colors aria-disabled:cursor-default ${kPhaseClasses[phase]} ${classes.button}`}
      >
        {percentage === undefined ? (
          <>
            <Icon
              aria-hidden="true"
              className={`size-4.5 shrink-0 ${phase === "waiting" ? "" : classes.icon} ${iconClasses}`}
            />
            {look !== "icon" && text}
          </>
        ) : (
          <>
            <span
              aria-hidden="true"
              className="absolute inset-y-0 left-0 bg-flash-fill"
              style={{ width: `${percentage}%` }}
            />
            <span className={`relative tabular-nums ${look === "icon" ? "text-[0.6875rem]" : ""}`}>{percentage}%</span>
          </>
        )}
      </button>
      <span aria-live="polite" data-testid="deploy-news" className="sr-only">
        {news}
      </span>
    </>
  );
}
