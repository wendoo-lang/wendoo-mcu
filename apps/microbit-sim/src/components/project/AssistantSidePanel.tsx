import { type AssistantNews, AssistantPanel, brainPlacesOf, brainSurfaceOf } from "@wendoo/assistant-panel";
import { DocMarkdown } from "@wendoo/docs";
import { useEditedBrain, useOptionalBrainEditorConfig } from "@wendoo/ui";
import { useEffect, useMemo, useRef } from "react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import type { AssistantSize } from "@/services/microbit-sim-environment-store";
import { AssistantSizeArrow } from "./AssistantSizeArrow";

/** What the assistant's panel is given by the view that stands it. */
export interface AssistantSidePanelProps {
  size: AssistantSize;
  /** Hears of the size the person gives it. Absent for a panel of one size, which has no arrow. */
  onSizeChange: ((size: AssistantSize) => void) | undefined;
  /** Whether it can be `full`. */
  hasFullSize: boolean;
  /** What a dot on its arrow tells of. */
  news: AssistantNews | undefined;
}

/** Name to present the brain by while the editor stands no working copy of it. */
const kUnopenedBrainName = "Brain";

/**
 * The assistant's panel as this app mounts it, outside the editor: it stands the
 * brain of the `EditedBrainProvider` around it as the one an assistant turn may
 * reach, and shows that brain's conversation, or while folded its request box.
 */
export function AssistantSidePanel({ size, onSizeChange, hasFullSize, news }: AssistantSidePanelProps) {
  const { assistant, assistantWorkspaces: workspaces } = useMicrobitSimEnvironment();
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
  const wasArrowPressedRef = useRef(false);

  return (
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
        onSizeChange && (
          <AssistantSizeArrow
            size={size}
            hasFullSize={hasFullSize}
            onSizeChange={onSizeChange}
            news={news}
            wasPressedRef={wasArrowPressedRef}
          />
        )
      }
      onSend={() => {
        if (isFolded) {
          onSizeChange?.("open");
        }
      }}
    />
  );
}
