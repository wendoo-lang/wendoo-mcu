import { type EditedBrain, EditedBrainProvider } from "@wendoo/ui";
import { useState } from "react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import type { BrainDeploy } from "@/services/brain-deploy";
import type { SimulatorInstance } from "@/services/simulator";
import { AssistantSidePanel } from "../AssistantSidePanel";
import { BrainEditor, ProjectBrainEditorProvider } from "../BrainEditor";
import { MicrobitColumn } from "./MicrobitColumn";

interface OneMicrobitProps {
  /** The micro:bit shown. Another one of the same brain leaves the editor and the assistant as they are. */
  instance: SimulatorInstance;
  deploy: BrainDeploy;
  /** Whether the rules take the keyboard as the view comes, in place of the heading. */
  rulesTakeKeyboard: boolean;
  onShowAll: () => void;
}

/**
 * The view of one micro:bit: its column beside its brain, which is always open
 * in the editor. In a window narrower than 960 px they stand below each other.
 */
export function OneMicrobit({ instance, deploy, rulesTakeKeyboard, onShowAll }: OneMicrobitProps) {
  const { assistant, assistantWorkspaces } = useMicrobitSimEnvironment();
  const [area, setArea] = useState<HTMLElement | null>(null);
  const [editedBrain, setEditedBrain] = useState<EditedBrain | undefined>();
  return (
    <ProjectBrainEditorProvider>
      <main className="grid grow grid-cols-1 min-[960px]:min-h-0 min-[960px]:grid-cols-[22rem_minmax(0,1fr)] min-[960px]:@min-[1100px]/project:grid-cols-[30.25rem_minmax(0,1fr)]">
        <MicrobitColumn instance={instance} deploy={deploy} takesKeyboard={!rulesTakeKeyboard} onShowAll={onShowAll}>
          <EditedBrainProvider value={editedBrain}>
            <AssistantSidePanel workspaces={assistantWorkspaces} assistant={assistant} />
          </EditedBrainProvider>
        </MicrobitColumn>
        <div ref={setArea} className="h-[max(80dvh,30rem)] bg-brain-desk-from min-[960px]:h-auto" />
      </main>
      {area && (
        <BrainEditor
          brainId={instance.brainId}
          deploy={deploy}
          area={area}
          leavesKeyboard={!rulesTakeKeyboard}
          onEditedBrain={setEditedBrain}
        />
      )}
    </ProjectBrainEditorProvider>
  );
}
