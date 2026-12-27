/**
 * Drives this app's own assistant composition -- its target's manifest, the
 * workspaces its editor holds, and the assistant over both -- through whole
 * turns whose model calls are written out. Reads the result out of the
 * conversation and out of the editor's document.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { ruleIdAt } from "@wendoo/assistant-bridge/testing";
import type { ScriptedCall } from "@wendoo/assistant-harness/testing";
import { ScriptedTransport } from "@wendoo/assistant-harness/testing";
import { createAssistant, createEditedBrainWorkspaces, createPersonActivity } from "@wendoo/assistant-panel";
import { List } from "@wendoo/core/app";
import type { BrainPageDef, BrainRuleDef } from "@wendoo/core/brain/model";
import { BrainCommandHistory, BrainDef } from "@wendoo/core/brain/model";
import type { EditedBrain } from "@wendoo/ui";
import { createMicroBitV2Environment } from "@wendoo/wodal/targets/microbit-v2";
import { microBitV2TargetFacts } from "@wendoo/wodal/targets/microbit-v2/target-facts";

/** The WHEN tiles a written turn authors: button A going down. */
const authoredWhenTiles = ["tile.sensor->microbit-v2.button-a", "tile.modifier->microbit-v2.pressed"];

/** The DO tiles a written turn authors: showing a happy face. */
const authoredDoTiles = ["tile.actuator->microbit-v2.draw-image", "tile.literal->struct:<Image>->happy"];

/** Undoable history entries the authoring turn leaves, one per accepted proposal. */
const authoredEdits = 2;

/** One turn that looks at the catalog, authors the first rule of `edited`, and finishes. */
function authoring({ brainDef }: EditedBrain): readonly ScriptedCall[] {
  const ruleId = ruleIdAt(brainDef, "0/0");
  const placing = (side: string, tileIds: readonly string[]) => ({
    id: side,
    name: "propose_edit",
    input: { op: "placeTiles", ruleId, side, tileIds },
  });
  return [
    { toolCalls: [{ id: "look", name: "read_catalog", input: {} }] },
    { toolCalls: [placing("when", authoredWhenTiles), placing("do", authoredDoTiles)] },
    { text: ["It now shows a happy face when you press A."] },
  ];
}

/** The app's composition, with a model that plays `scripts`, one per conversation in the order they are begun. */
function appStand() {
  const scripts: (readonly ScriptedCall[])[] = [];
  const environment = createMicroBitV2Environment();
  const activity = createPersonActivity();
  const workspaces = createEditedBrainWorkspaces({
    environment,
    tileDocs: microBitV2TargetFacts.tileDocs(),
    activity,
  });
  const project = { id: "original" };
  const assistant = createAssistant({
    providers: [
      {
        id: "written",
        displayName: "Written",
        cost: "none",
        load: () =>
          Promise.resolve({
            id: "written",
            displayName: "Written",
            guide: { body: { en: "" }, links: [] },
            access: { kind: "key", looksValid: () => true },
            check: () => Promise.resolve(),
            createTransport: () => new ScriptedTransport(scripts.shift() ?? []),
          }),
      },
    ],
    storage: {
      person: () => undefined,
      isShared: () => false,
      savesShared: () => false,
      hasStopped: () => false,
      load: () => ({ connection: { kind: "key", key: "written-key" }, remembered: true }),
      save: () => {},
      clear: () => {},
      loadChoice: () => "written",
      saveChoice: () => {},
      clearChoice: () => {},
      wasSpendingTold: () => false,
      noteSpendingTold: () => {},
      subscribe: () => () => {},
    },
    manifest: microBitV2TargetFacts.manifest(),
    workspace: workspaces.workspaceFor,
    scope: () => project.id,
    activity,
  });

  /** Open a working copy of a brain named `name`, as the editor does. */
  const openEditorOn = (name: string, more: Partial<EditedBrain> = {}): EditedBrain => {
    const edited: EditedBrain = {
      brainDef: BrainDef.emptyBrainDef(environment.brainServices, name).workingCopy(
        List.from(environment.tileCatalogs())
      ),
      history: new BrainCommandHistory(),
      reveal: () => {},
      takeKeyboard: () => false,
      ...more,
    };
    workspaces.setEditedBrain(edited);
    return edited;
  };
  /** The conversation about `edited` in the open project. */
  const about = (edited: EditedBrain) => assistant.conversation(edited.brainDef.id());
  /** Resolves once no turn about `edited` runs. */
  const settled = async (edited: EditedBrain): Promise<void> => {
    while (
      about(edited)
        .getState()
        .turns.some((turn) => !turn.ending)
    ) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  };
  const send = (edited: EditedBrain, text: string): void => {
    about(edited).setDraft(text);
    about(edited).send();
  };
  /** Ask for `text` about `edited` and wait for the turn to end. */
  const ask = async (edited: EditedBrain, text: string): Promise<void> => {
    send(edited, text);
    await settled(edited);
  };
  return { about, activity, ask, openEditorOn, project, scripts, send, settled, workspaces };
}

/** The tile ids on `side` of the document's first rule. */
function ruleSideTileIds(brainDef: BrainDef, side: "when" | "do"): string[] {
  const page = brainDef.pages().get(0) as BrainPageDef;
  const rule = page.children().get(0) as BrainRuleDef;
  return (side === "when" ? rule.when() : rule.do())
    .tiles()
    .toArray()
    .map((tile) => tile.tileId);
}

describe("a turn over this app's composition", () => {
  test("lands its tiles in the editor's document as entries its own undo takes back", async () => {
    const { about, ask, openEditorOn, scripts } = appStand();
    const edited = openEditorOn("Greeter");
    scripts.push(authoring(edited));

    await ask(edited, "show a happy face when I press A");

    const [turn] = about(edited).getState().turns;
    assert.equal(turn?.ending?.kind, "finished");
    assert.deepEqual(turn?.changes?.rules, { added: 1, changed: 0, removed: 0 });
    assert.deepEqual(ruleSideTileIds(edited.brainDef, "when"), authoredWhenTiles);
    assert.deepEqual(ruleSideTileIds(edited.brainDef, "do"), authoredDoTiles);
    assert.equal(edited.history.undoDepth(), authoredEdits);
  });

  test("ends when the person stops it", async () => {
    const { about, openEditorOn, scripts, send, settled } = appStand();
    const edited = openEditorOn("Greeter");
    scripts.push([{ thinks: true, hangs: true }]);

    send(edited, "keep going forever");
    about(edited).stop();
    await settled(edited);

    assert.deepEqual(
      about(edited)
        .getState()
        .turns.map(({ ending }) => ending?.kind),
      ["stopped"]
    );
  });
});

describe("whose conversation it is", () => {
  test("each brain keeps its own, and a turn reaches the one the editor holds", async () => {
    const { about, ask, openEditorOn, scripts } = appStand();
    for (const name of ["Greeter", "Counter"]) {
      const edited = openEditorOn(name);
      scripts.push(authoring(edited));
      await ask(edited, name);

      assert.deepEqual(
        about(edited)
          .getState()
          .turns.map(({ request }) => request),
        [{ kind: "text", text: name }]
      );
      assert.deepEqual(ruleSideTileIds(edited.brainDef, "when"), authoredWhenTiles);
    }
  });

  test("a project and its copy, whose brains share their ids, have conversations of their own", async () => {
    const { about, ask, openEditorOn, project, scripts } = appStand();
    const edited = openEditorOn("Greeter");
    scripts.push([{ text: ["Which face?"] }]);
    await ask(edited, "show a face");

    project.id = "copy";
    assert.equal(about(edited).getState().turns.length, 0);
    project.id = "original";
    assert.equal(about(edited).getState().turns.length, 1);
  });

  test("it carries on once the brain's editor is opened again", async () => {
    const { about, ask, openEditorOn, scripts, workspaces } = appStand();
    const edited = openEditorOn("Greeter");
    scripts.push([{ text: ["Which face?"] }, { text: ["The happy one."] }]);
    await ask(edited, "show a face");

    workspaces.setEditedBrain(undefined);
    workspaces.setEditedBrain(edited);
    await ask(edited, "the happy one");

    assert.deepEqual(
      about(edited)
        .getState()
        .turns.map(({ ending }) => ending?.kind),
      ["finished", "finished"]
    );
  });
});

describe("the person's own hands on the brain being edited", () => {
  test("a turn's own edits are not taken for the person's", async () => {
    const { activity, ask, openEditorOn, scripts } = appStand();
    const edited = openEditorOn("Greeter");
    scripts.push(authoring(edited));

    await ask(edited, "show a happy face when I press A");

    assert.equal(edited.history.undoDepth(), authoredEdits, "the turn's edits really reached the history");
    assert.equal(activity.mutations(edited.brainDef.id()), 0);
  });

  test("an edit of theirs ends the turn at its next call and keeps what already landed", async () => {
    const { about, activity, ask, openEditorOn, scripts } = appStand();
    // The person's edit comes the moment the turn's first one lands.
    let hasEdited = false;
    const edited = openEditorOn("Greeter", {
      reveal: () => {
        if (hasEdited) return;
        hasEdited = true;
        activity.noteMutation(edited.brainDef.id());
      },
    });
    scripts.push(authoring(edited));

    await ask(edited, "show a happy face when I press A");

    assert.deepEqual(
      about(edited)
        .getState()
        .turns.map(({ ending }) => ending?.kind),
      ["person-took-over"]
    );
    assert.deepEqual(ruleSideTileIds(edited.brainDef, "when"), authoredWhenTiles);
    assert.deepEqual(ruleSideTileIds(edited.brainDef, "do"), []);
  });

  test("the view is left alone while they are working the rules", async () => {
    const { activity, ask, openEditorOn, scripts } = appStand();
    const revealed: unknown[] = [];
    const edited = openEditorOn("Greeter", { reveal: (place) => revealed.push(place) });
    scripts.push(authoring(edited));
    activity.noteInteraction(edited.brainDef.id());

    await ask(edited, "show a happy face when I press A");

    assert.equal(edited.history.undoDepth(), authoredEdits, "the edits landed all the same");
    assert.deepEqual(revealed, []);
  });
});
