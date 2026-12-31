import type { Assistant, EditedBrainWorkspaces } from "@wendoo/assistant-panel";
import { AssistantPanel, brainPlacesOf, brainSurfaceOf } from "@wendoo/assistant-panel";
import { DocMarkdown } from "@wendoo/docs";
import { useEditedBrain, useOptionalBrainEditorConfig } from "@wendoo/ui";
import { useEffect, useMemo } from "react";

/** What the assistant's panel is given by the view that stands it. */
export interface AssistantSidePanelProps {
  /** The workspaces a turn's tool calls run against. */
  workspaces: EditedBrainWorkspaces;
  /** The assistant the panel holds, and the person's way to its providers. */
  assistant: Assistant;
}

/** Name to present the brain by while the editor stands no working copy of it. */
const kUnopenedBrainName = "Brain";

/**
 * The assistant's panel as this app mounts it, outside the editor: it stands the
 * brain of the `EditedBrainProvider` around it as the one an assistant turn may
 * reach, and shows that brain's conversation.
 */
export function AssistantSidePanel({ workspaces, assistant }: AssistantSidePanelProps) {
  const edited = useEditedBrain();
  const editorConfig = useOptionalBrainEditorConfig();
  const brainSurface = useMemo(() => brainSurfaceOf(editorConfig, edited?.brainDef.catalog()), [editorConfig, edited]);
  const brainPlaces = useMemo(() => brainPlacesOf(edited, workspaces), [edited, workspaces]);

  useEffect(() => {
    workspaces.setEditedBrain(edited);
    return () => workspaces.setEditedBrain(undefined);
  }, [edited, workspaces]);

  return (
    <AssistantPanel
      assistant={assistant}
      brainId={edited?.brainDef.id()}
      renderGuide={(markdown) => <DocMarkdown>{markdown}</DocMarkdown>}
      name={edited?.brainDef.name() ?? kUnopenedBrainName}
      onLeaveIntent={edited?.takeKeyboard}
      brainSurface={brainSurface}
      brainPlaces={brainPlaces}
      libraryOffers={workspaces.libraryOffers}
    />
  );
}
