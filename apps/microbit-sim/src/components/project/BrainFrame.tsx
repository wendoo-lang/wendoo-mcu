import { staticAssetUrl } from "@wendoo/ui";
import { Pencil, Plus } from "lucide-react";
import { useRef, useState } from "react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import type { BrainDeploy } from "@/services/brain-deploy";
import type { BrainRecord } from "@/services/microbit-sim-environment-store";
import { microbitLabelParts } from "@/services/project-microbits";
import type { SimulatorInstance } from "@/services/simulator";
import { ConfirmDialog } from "../ConfirmDialog";
import { NameField } from "../NameField";
import { BrainMenu } from "./BrainMenu";
import { type FramePlace, kFrameMeasures, kPhoneFrameMeasures } from "./boards-layout";
import { DeployButton } from "./DeployButton";
import { MicrobitCell } from "./MicrobitCell";
import { ProblemMark, useBrainTrouble } from "./ProblemMark";
import { RoundIconButton } from "./RoundIconButton";

/** From this width on, in CSS pixels, a frame has room for the words on Flash and Edit beside a name of eight letters. */
const kRoomForWords = 440;

/** A frame narrower than this, in CSS pixels, has no room for a Flash button beside such a name. */
const kRoomForFlash = 315;

/** What the button that adds a micro:bit takes of the room beside the name, on a phone, in CSS pixels. */
const kAddButton = 45;

/** What Edit says of what troubles its brain. */
const kEditNotes = { stopped: "A problem stops this brain", warned: "This brain has a warning" } as const;

interface BrainFrameProps {
  brain: BrainRecord;
  /** Every micro:bit of the brain, in order. */
  microbits: readonly SimulatorInstance[];
  place: FramePlace;
  /** Whether it stands on a phone, whose frames add a micro:bit by a button beside the name. */
  isPhone: boolean;
  deploy: BrainDeploy;
  onEdit: () => void;
  /** Asked for the micro:bit `id` beside the brain. */
  onOpenMicrobit: (id: string) => void;
  /** The brain, or one of its micro:bits, was deleted here. */
  onDeleted: () => void;
}

/** A brain in the view of all: its name with what can be done with it, its micro:bits, and the button that adds one. */
export function BrainFrame({
  brain,
  microbits,
  place,
  isPhone,
  deploy,
  onEdit,
  onOpenMicrobit,
  onDeleted,
}: BrainFrameProps) {
  const store = useMicrobitSimEnvironment();
  const [isRenaming, setIsRenaming] = useState(false);
  const [asksToDelete, setAsksToDelete] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const { border, paddingTop, padding, nameRow, cellGap, cellPadding, addRow } = isPhone
    ? kPhoneFrameMeasures
    : kFrameMeasures;
  const { id, name } = brain;
  const trouble = useBrainTrouble(id);
  const hasWords = place.width >= kRoomForWords;
  const hasFlash = place.width - (isPhone ? kAddButton : 0) >= kRoomForFlash;
  // The field of a name takes the place of the buttons where they leave it too little.
  const hasButtons = hasWords || !isRenaming;
  const hasFreePlace = microbits.length % place.columns !== 0;
  return (
    <section
      aria-label={name}
      data-testid="brain-frame"
      className={`shrink-0 border-band-frame-edge bg-band-frame ${isPhone ? "rounded-[1.375rem]" : "rounded-[1.625rem]"}`}
      style={{
        width: place.width,
        height: place.height,
        borderWidth: border,
        padding: `${paddingTop}px ${padding}px ${padding}px`,
      }}
    >
      <div className={`flex items-center px-1 ${hasWords ? "gap-2.5" : "gap-1.25"}`} style={{ height: nameRow }}>
        <img src={staticAssetUrl("assets/brain/icons/brain2.svg")} alt="" className="size-6.5 shrink-0 rounded-sm" />
        {isRenaming ? (
          <NameField
            value={name}
            label={`Name of the brain ${name}`}
            className="w-full"
            onRename={(newName) => store.renameBrain(id, newName)}
            onClose={(isLeft) => {
              setIsRenaming(false);
              if (!isLeft) {
                menuButtonRef.current?.focus();
              }
            }}
          />
        ) : (
          <h3
            title={name}
            className={`min-w-0 text-[1.1875rem] font-semibold ${isPhone ? "line-clamp-2 leading-5.5 wrap-anywhere" : "truncate"}`}
          >
            {name}
          </h3>
        )}
        {hasButtons && isPhone && (
          <span className="ml-auto flex">
            <RoundIconButton
              icon={Plus}
              label={`Add a micro:bit to ${name}`}
              data-testid="add-microbit"
              onClick={() => void store.addMicrobit(id)}
            />
          </span>
        )}
        {hasButtons && hasFlash && (
          <span className={isPhone ? "flex" : "ml-auto flex"}>
            <DeployButton deploy={deploy} brain={brain} look={hasWords ? "both" : "icon"} />
          </span>
        )}
        {hasButtons && (
          <span className={`relative shrink-0 ${hasFlash || isPhone ? "" : "ml-auto"}`}>
            <button
              type="button"
              data-testid="brain-edit"
              aria-label={`Edit ${name}${trouble ? `. ${kEditNotes[trouble]}` : ""}`}
              title={trouble ? kEditNotes[trouble] : `Edit ${name}`}
              className={`inline-flex min-h-10 min-w-10 pointer-coarse:min-h-11 pointer-coarse:min-w-11 cursor-pointer items-center justify-center gap-1.75 rounded-full bg-white text-[0.9375rem] font-semibold text-band-shade transition-colors hover:bg-white/85 ${hasWords ? "pr-4 pl-3" : ""}`}
              onClick={onEdit}
            >
              <Pencil aria-hidden="true" className="size-4.25" />
              {hasWords && "Edit"}
            </button>
            {trouble && <ProblemMark trouble={trouble} />}
          </span>
        )}
        <BrainMenu
          ref={menuButtonRef}
          brain={brain}
          deploy={deploy}
          hasDeployEntry={!hasFlash}
          onRename={() => setIsRenaming(true)}
          onDelete={() => setAsksToDelete(true)}
        />
      </div>
      <ul
        className="grid"
        style={{
          gridTemplateColumns: isPhone
            ? `repeat(${place.columns}, minmax(0, 1fr))`
            : `repeat(${place.columns}, ${place.boardWidth + 2 * cellPadding}px)`,
          gap: cellGap,
        }}
      >
        {microbits.map((instance) => (
          <MicrobitCell
            key={instance.id}
            instance={instance}
            label={microbitLabelParts(instance, microbits, name)}
            boardWidth={place.boardWidth}
            isPhone={isPhone}
            onOpen={() => onOpenMicrobit(instance.id)}
            onDeleted={onDeleted}
          />
        ))}
        {/* One element in both places, so that the button keeps the keyboard as it moves. */}
        {!isPhone && (
          <li key="add" className={hasFreePlace ? "flex" : "col-span-full flex"} style={{ minHeight: addRow }}>
            <button
              type="button"
              data-testid="add-microbit"
              aria-label={`Add a micro:bit to ${name}`}
              className={`flex w-full cursor-pointer items-center justify-center gap-2 rounded-[1.125rem] border-2 border-dashed border-band-dash text-[0.9375rem] font-semibold transition-colors hover:bg-white/8 ${hasFreePlace ? "flex-col" : ""}`}
              onClick={() => void store.addMicrobit(id)}
            >
              <Plus aria-hidden="true" className="size-5" />
              Add a micro:bit
            </button>
          </li>
        )}
      </ul>
      {asksToDelete && (
        <ConfirmDialog
          title="Delete brain"
          message={`Delete "${name}" and its micro:bits? This cannot be undone.`}
          confirmLabel="Delete"
          destructive
          onConfirm={async () => {
            await store.removeBrain(id);
            onDeleted();
          }}
          onClose={() => setAsksToDelete(false)}
        />
      )}
    </section>
  );
}
