import { answerAnnouncement, useAssistantNews } from "@wendoo/assistant-panel";
import type { EditedBrain, OpenTilePicker } from "@wendoo/ui";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import type { BrainDeploy } from "@/services/brain-deploy";
import type { AssistantSize, PhoneTab } from "@/services/microbit-sim-environment-store";
import type { SimulatorInstance } from "@/services/simulator";
import { BrainEditor, ProjectBrainEditorProvider } from "../BrainEditor";
import { MicrobitColumn } from "./MicrobitColumn";
import { PhoneTabs } from "./PhoneTabs";
import { columnParts, hasTabs, type ProjectLayout } from "./project-layout";

interface OneMicrobitProps {
  /** The micro:bit shown. Another one of the same brain leaves the editor and the assistant as they are. */
  instance: SimulatorInstance;
  deploy: BrainDeploy;
  layout: ProjectLayout;
  /** The editor's tile picker while it is open. */
  tilePicker: OpenTilePicker | undefined;
  onTilePicker: (picker: OpenTilePicker | undefined) => void;
  /** Whether an on-screen keyboard is up. */
  isTyping: boolean;
  /** Whether the rules take the keyboard as the view comes, in place of the heading. */
  rulesTakeKeyboard: boolean;
  onShowAll: () => void;
}

/** Where the brain editor stands in the view, beside the small board where that stands, and the assistant on a phone. */
function areaPlace(layout: ProjectLayout, hasSmallBoard: boolean): string {
  if (layout === "wide") {
    return "";
  }
  if (hasSmallBoard) {
    return layout === "sideways" ? "absolute inset-y-0 right-0 left-31" : "absolute inset-x-0 top-20 bottom-0";
  }
  return layout === "upright" ? "absolute inset-x-0 top-(--board-top) bottom-0" : "absolute inset-0";
}

/**
 * The view of one micro:bit: the micro:bit, its brain, which is always open in the
 * editor, and the assistant, placed as `layout` says. All three stay mounted as the
 * layout or the tab of a phone changes. What a phone does not show lies under what it
 * shows, out of reach. Render it in an element that carries the `data-layout`.
 */
export function OneMicrobit({
  instance,
  deploy,
  layout,
  tilePicker,
  onTilePicker,
  isTyping,
  rulesTakeKeyboard,
  onShowAll,
}: OneMicrobitProps) {
  const store = useMicrobitSimEnvironment();
  const { assistant } = store;
  const [area, setArea] = useState<HTMLElement | null>(null);
  const [tab, setTabShown] = useState(store.phoneTab);
  const setTab = (next: PhoneTab) => {
    store.phoneTab = next;
    setTabShown(next);
  };
  const [tabBrainId, setTabBrainId] = useState(instance.brainId);
  // Another brain comes under the tab that the store has for it.
  if (instance.brainId !== tabBrainId) {
    setTabBrainId(instance.brainId);
    setTabShown(store.phoneTab);
  }
  const isTabbed = hasTabs(layout);
  const isEditorCovered = isTabbed && tab !== "brain";

  const hasProvider = useSyncExternalStore(
    assistant.providers.subscribe,
    () => assistant.providers.getState().inUse !== undefined
  );
  const [chosenSize, setChosenSize] = useState(store.assistantSize);
  const setAssistantSize = (next: AssistantSize) => {
    store.assistantSize = next;
    setChosenSize(next);
  };
  let assistantSize = hasProvider ? chosenSize : "folded";
  if (isTabbed || (layout === "upright" && assistantSize === "full")) {
    assistantSize = "open";
  }

  const [editorBrain, setEditorBrain] = useState<EditedBrain | undefined>();
  const latest = useRef({ setTab, isEditorCovered });
  latest.current = { setTab, isEditorCovered };
  /** The brain as the assistant is given it: a place the person asks for comes in sight, and rules under another tab take no keyboard. */
  const editedBrain = useMemo(
    (): EditedBrain | undefined =>
      editorBrain && {
        ...editorBrain,
        reveal: (place, isAskedByPerson) => {
          const comesInSight = isAskedByPerson && latest.current.isEditorCovered;
          if (comesInSight) {
            flushSync(() => latest.current.setTab("brain"));
          }
          editorBrain.reveal(place, isAskedByPerson);
          if (comesInSight) {
            editorBrain.takeKeyboard();
          }
        },
        takeKeyboard: () => !latest.current.isEditorCovered && editorBrain.takeKeyboard(),
      },
    [editorBrain]
  );

  const parts = columnParts({ layout, tab, assistantSize, isPicking: tilePicker !== undefined, isTyping });
  const place = areaPlace(layout, parts.hasSmallBoard);
  const news = useAssistantNews(
    assistant,
    editedBrain?.brainDef.id(),
    parts.hasAssistant && assistantSize !== "folded",
    store.seenAssistantTurns
  );
  return (
    <ProjectBrainEditorProvider>
      {isTabbed && !tilePicker && !isTyping && <PhoneTabs tab={tab} onTabChange={setTab} news={news} />}
      {/* Over the editor, which stands at the end of the body, where a phone shows something else. */}
      <div
        className={`@container/project relative flex min-h-0 min-w-0 grow flex-col sideways:col-start-2 sideways:row-start-1 sideways:row-end-4 ${isEditorCovered ? "z-41" : ""}`}
      >
        {answerAnnouncement(news)}
        <main className="min-h-0 grow wide:grid wide:grid-cols-[22rem_minmax(0,1fr)] wide:@min-[1100px]/project:grid-cols-[30.25rem_minmax(0,1fr)] small:[container-type:size] phone:[--board-width:min(85cqw,26rem,(100cqh-5.5rem)*1.226)] sideways:[--board-width:min(26.25rem,(100cqh-2.5rem)*1.226,100cqw-17rem)] upright:[--board-top:clamp(15.5rem,100cqh-24.5rem,29.125rem)] upright:[--board-width:min(19.875rem,44cqw,(var(--board-top)-5.75rem)*1.226)]">
          <MicrobitColumn
            instance={instance}
            editedBrain={editedBrain}
            deploy={deploy}
            parts={parts}
            assistantPlace={isTabbed ? `${place} p-2 phone:p-2.5` : ""}
            assistantSize={assistantSize}
            onAssistantSizeChange={isTabbed ? undefined : setAssistantSize}
            hasFullSize={layout === "wide"}
            news={news}
            takesKeyboard={!rulesTakeKeyboard}
            onShowBoard={() => {
              if (isTabbed) {
                setTab("microbit");
              } else if (tilePicker) {
                tilePicker.close();
              } else {
                setAssistantSize("open");
              }
            }}
            onShowAll={onShowAll}
          />
          <div
            ref={setArea}
            data-testid="editor-area"
            className={`wide:bg-brain-desk-from small:pointer-events-none ${place}`}
          />
        </main>
      </div>
      {area && (
        <BrainEditor
          brainId={instance.brainId}
          deploy={deploy}
          area={area}
          isCovered={isEditorCovered}
          leavesKeyboard={!rulesTakeKeyboard}
          onEditedBrain={setEditorBrain}
          onTilePicker={onTilePicker}
        />
      )}
    </ProjectBrainEditorProvider>
  );
}
