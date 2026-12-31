import { Download, Usb } from "lucide-react";
import { useSyncExternalStore } from "react";
import type { BrainDeploy } from "@/services/brain-deploy";
import { microbitFlasher } from "@/services/microbit-flasher";

interface DeployButtonProps {
  deploy: BrainDeploy;
  brainId: string;
}

/**
 * The one button that takes the brain `brainId` toward a real micro:bit, by the
 * route of this browser: it connects one or flashes to the connected one, writes
 * to the MICROBIT drive, or downloads the file to copy there.
 */
export function DeployButton({ deploy, brainId }: DeployButtonProps) {
  const isPaired = useSyncExternalStore(microbitFlasher.subscribe, microbitFlasher.isPaired);
  const isWriting = useSyncExternalStore(deploy.subscribe, deploy.getWritingBrainId) !== undefined;
  const connects = deploy.route === "usb" && !isPaired;
  const [text, name] =
    deploy.route === "download"
      ? ["Download", "Download for a micro:bit"]
      : connects
        ? ["Connect", "Connect micro:bit"]
        : [isWriting ? "Flashing..." : "Flash", "Flash to the micro:bit"];
  const Icon = deploy.route === "download" ? Download : Usb;
  const press = () => {
    if (deploy.route === "download") {
      deploy.downloadHex(brainId);
    } else {
      void (connects ? deploy.connect() : deploy.flash(brainId));
    }
  };
  return (
    <button
      type="button"
      data-testid="deploy-button"
      data-action={deploy.route === "download" ? "download" : connects ? "connect" : "flash"}
      aria-label={name}
      title={name}
      // Not `disabled`, which would drop the keyboard while the drive is written. Another flash does nothing then.
      aria-disabled={isWriting}
      onClick={press}
      className="inline-flex min-h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-primary px-3.75 text-[0.9375rem] font-semibold whitespace-nowrap text-primary-foreground transition-colors hover:bg-primary/85 aria-disabled:cursor-default aria-disabled:opacity-60 @min-[1100px]/project:min-w-24 @min-[1100px]/project:pl-3"
    >
      <Icon
        aria-hidden="true"
        className={`hidden size-4.5 @min-[1100px]/project:block ${deploy.route === "download" ? "" : "rotate-45"}`}
      />
      {text}
    </button>
  );
}
