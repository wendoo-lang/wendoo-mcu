import type { BrainDeploy } from "@/services/brain-deploy";
import type { BrainRecord } from "@/services/microbit-sim-environment-store";
import { useDeployAction } from "./use-deploy-action";

/** What the button shows: its icon and its word, one of them, or the icon only where the project screen is wide. */
type DeployButtonLook = "both" | "icon" | "word-first";

const kLookClasses: Readonly<Record<DeployButtonLook, { button: string; icon: string }>> = {
  both: { button: "pr-4 pl-3", icon: "" },
  icon: { button: "w-10", icon: "" },
  "word-first": {
    button: "px-3.75 @min-[1100px]/project:min-w-24 @min-[1100px]/project:pl-3",
    icon: "hidden @min-[1100px]/project:block",
  },
};

interface DeployButtonProps {
  deploy: BrainDeploy;
  brain: BrainRecord;
  look: DeployButtonLook;
}

/** The green button that takes `brain` toward a real micro:bit, as {@link useDeployAction} says. */
export function DeployButton({ deploy, brain, look }: DeployButtonProps) {
  const { icon: Icon, iconClasses, text, label, isUnavailable, run } = useDeployAction(deploy, brain);
  const classes = kLookClasses[look];
  return (
    <button
      type="button"
      data-testid="deploy-button"
      aria-label={label}
      title={label}
      // Not `disabled`, which would drop the keyboard while a brain is flashed, and the press that asks why.
      aria-disabled={isUnavailable}
      onClick={run}
      className={`inline-flex min-h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-primary text-[0.9375rem] font-semibold whitespace-nowrap text-primary-foreground transition-colors hover:bg-primary/85 aria-disabled:cursor-default aria-disabled:opacity-60 ${classes.button}`}
    >
      <Icon aria-hidden="true" className={`size-4.5 ${classes.icon} ${iconClasses}`} />
      {look !== "icon" && text}
    </button>
  );
}
