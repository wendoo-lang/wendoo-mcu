import {
  AssistantPanel,
  answerAnnouncement,
  brainPlacesOf,
  brainSurfaceOf,
  useAssistantNews,
} from "@wendoo/assistant-panel";
import { DocMarkdown } from "@wendoo/docs";
import { useEditedBrain, useOptionalBrainEditorConfig } from "@wendoo/ui";
import { useEffect, useMemo, useRef } from "react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import type { AssistantSize } from "@/services/microbit-sim-environment-store";
import { AssistantSizeArrow } from "./AssistantSizeArrow";

/** What the assistant's panel is given by the view that stands it. */
export interface AssistantSidePanelProps {
  size: AssistantSize;
  onSizeChange: (size: AssistantSize) => void;
}

/** Name to present the brain by while the editor stands no working copy of it. */
const kUnopenedBrainName = "Brain";

/**
 * The assistant's panel as this app mounts it, outside the editor: it stands the
 * brain of the `EditedBrainProvider` around it as the one an assistant turn may
 * reach, and shows that brain's conversation, or while folded its request box.
 */
export function AssistantSidePanel({ size, onSizeChange }: AssistantSidePanelProps) {
  const { assistant, assistantWorkspaces: workspaces, seenAssistantTurns } = useMicrobitSimEnvironment();
  const edited = useEditedBrain();
  const editorConfig = useOptionalBrainEditorConfig();
  const brainSurface = useMemo(() => brainSurfaceOf(editorConfig, edited?.brainDef.catalog()), [editorConfig, edited]);
  const brainPlaces = useMemo(() => brainPlacesOf(edited, workspaces), [edited, workspaces]);

  useEffect(() => {
    workspaces.setEditedBrain(edited);
    return () => workspaces.setEditedBrain(undefined);
  }, [edited, workspaces]);

  const brainId = edited?.brainDef.id();
  const isFolded = size === "folded";
  const news = useAssistantNews(assistant, brainId, !isFolded, seenAssistantTurns);
  const wasArrowPressedRef = useRef(false);

  return (
    <>
      {answerAnnouncement(news)}
      <AssistantPanel
        assistant={assistant}
        brainId={brainId}
        renderGuide={(markdown) => <DocMarkdown>{markdown}</DocMarkdown>}
        name={edited?.brainDef.name() ?? kUnopenedBrainName}
        onLeaveIntent={edited?.takeKeyboard}
        brainSurface={brainSurface}
        brainPlaces={brainPlaces}
        libraryOffers={workspaces.libraryOffers}
        isPlain
        isFolded={isFolded}
        appControl={
          <AssistantSizeArrow size={size} onSizeChange={onSizeChange} news={news} wasPressedRef={wasArrowPressedRef} />
        }
        onSend={() => {
          if (isFolded) {
            onSizeChange("open");
          }
        }}
      />
    </>
  );
}
