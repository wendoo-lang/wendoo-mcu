/** The dialog that `test-only-brain-editor` puts in place of the shared brain editor's. */

import type { ContinuousBrainEditorDialogProps, EditedBrainPlace } from "@wendoo/ui";
import { createElement, useLayoutEffect, useState } from "react";

/** What the editor was asked of in the test: the places shown, and how often it was given the keyboard. */
export const asked: { places: EditedBrainPlace[]; keyboard: number } = { places: [], keyboard: 0 };

export function BrainEditorDialog(props: ContinuousBrainEditorDialogProps) {
  const { editingState, onEditedBrain, onTilePicker, surfaceOver } = props;
  const [isPicking, setIsPicking] = useState(false);
  const isCovered = surfaceOver?.isModal === true;
  useLayoutEffect(() => {
    const { brainDef, history } = editingState!;
    onEditedBrain?.({
      brainDef,
      history,
      reveal: (place) => asked.places.push(place),
      takeKeyboard: () => {
        asked.keyboard++;
        return true;
      },
    });
    return () => onEditedBrain?.(undefined);
  }, [editingState, onEditedBrain]);
  useLayoutEffect(() => {
    if (isCovered) {
      setIsPicking(false);
    }
  }, [isCovered]);
  useLayoutEffect(() => {
    if (!isPicking) {
      return;
    }
    onTilePicker?.({ close: () => setIsPicking(false) });
    return () => onTilePicker?.(undefined);
  }, [isPicking, onTilePicker]);
  return createElement(
    "div",
    { "data-testid": "brain-editor", inert: isCovered },
    createElement("button", { type: "button", "data-testid": "editor-tile", onClick: () => setIsPicking(true) })
  );
}
