/**
 * The badge at the corner of a tile, mounted with the shared editor's own
 * components in a page that is stood in for: what shows its message, by mouse, by
 * a finger and by key, what closes it, and what a press does on a tile whose code
 * does not compile.
 */

import "./test-only-one-react";
import "./test-only-popups";
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { coreModule, createWendooEnvironment } from "@wendoo/core/app";
import { type IBrainTileDef, RuleSide } from "@wendoo/core/brain";
import { BrainCommandHistory, BrainDef, type BrainRuleDef } from "@wendoo/core/brain/model";
import type { BrainEditorConfig } from "@wendoo/ui";
import type { PageGridBinding } from "@wendoo/ui/brain-editor/PageGridContext";
import type { TileBadge } from "@wendoo/ui/brain-editor/tile-badges";
import { act, createElement } from "react";
import type { Root } from "react-dom/client";
import { closeStandInPage, openStandInPage, type StandInNode } from "./test-only-dom";

const { createRoot } = await import("react-dom/client");
const { BrainEditorProvider, BrainTileEditor } = await import("@wendoo/ui");
const { ArmedTargetProvider } = await import("@wendoo/ui/brain-editor/ArmedTargetContext");
const { PageGridProvider } = await import("@wendoo/ui/brain-editor/PageGridContext");
const { RuleSelectionProvider } = await import("@wendoo/ui/brain-editor/RuleSelectionContext");

const PROBLEM: TileBadge = { type: "warning", message: "what is wrong" };
const BROKEN: TileBadge = { type: "error", message: "its code is wrong", isOfBrokenTile: true };

describe("the badge of a tile", () => {
  const environment = createWendooEnvironment({ modules: [coreModule()] });
  let page: StandInNode;
  let root: Root;
  /** Told of each arming of the tile, and of each closing of the picker. */
  let arm: ReturnType<typeof mock.fn<() => void>>;
  let disarm: ReturnType<typeof mock.fn<() => void>>;

  beforeEach(() => {
    page = openStandInPage();
    root = createRoot(page as unknown as HTMLElement);
    arm = mock.fn();
    disarm = mock.fn();
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    closeStandInPage();
  });

  /** Show a tile with `badge`, and whether the page's selection rests on it. */
  async function show(badge: TileBadge | undefined, options: Partial<BrainEditorConfig> = {}, isSelected = true) {
    const tileDef = environment
      .tileCatalogs()
      .map((catalog) => catalog.get("tile.actuator->restart-page"))
      .find((def): def is IBrainTileDef => def !== undefined)!;
    const ruleDef = environment
      .withServices((services) => BrainDef.emptyBrainDef(services))
      .pages()
      .get(0)
      .appendNewRule() as BrainRuleDef;
    const tile = createElement(BrainTileEditor, {
      tileDef,
      tileIndex: 0,
      side: RuleSide.Do,
      ruleDef,
      commandHistory: new BrainCommandHistory(),
      badge,
      targetOnRule: null,
      armEditPoint: arm,
    });
    const cell = { kind: "tile", ruleId: ruleDef.ruleId(), side: RuleSide.Do, tileIndex: 0 } as const;
    const selected = createElement(RuleSelectionProvider, { value: isSelected ? cell : undefined }, tile);
    const grid = createElement(PageGridProvider, { value: {} as PageGridBinding }, selected);
    const controller = { target: null, arm: () => {}, disarm, mode: null, reportMode: () => {} };
    const config: BrainEditorConfig = {
      dataTypeIcons: new Map(),
      dataTypeNames: new Map(),
      customLiteralTypes: [],
      ...options,
    };
    await act(async () =>
      root.render(
        createElement(BrainEditorProvider, { config }, createElement(ArmedTargetProvider, { value: controller }, grid))
      )
    );
  }

  const badge = () => page.all("[data-brain-badge]")[0]!;
  const tile = () => page.all("[data-page-grid-cell]")[0]!;
  const popup = () => page.all("[data-brain-badge-popup]")[0];
  const keyboardIsOn = (node: StandInNode | undefined) => page.ownerDocument.activeElement === node;

  /** Deliver an event at the document, whose listeners in the capture phase come first, and to the page. */
  async function send(type: string, node: StandInNode, fields: object = {}): Promise<void> {
    await act(async () => {
      page.ownerDocument.deliver(type, node, fields);
      page.deliver(type, node, { button: 0, ...fields });
    });
  }
  const press = async (node: StandInNode) => {
    await send("pointerdown", node);
    await send("click", node, { detail: 1 });
  };

  it("shows its message by a press, which leaves the tile alone, and hides it by another", async () => {
    await show(PROBLEM);
    assert.equal(popup(), undefined);
    await press(badge());
    assert.equal(popup()?.text, PROBLEM.message);
    assert.equal(badge().attributes.get("aria-expanded"), "true");
    await press(badge());
    assert.equal(popup(), undefined);
    assert.equal(arm.mock.callCount(), 0);

    await press(tile());
    assert.equal(arm.mock.callCount(), 1);
  });

  it("shows it under a resting mouse, and not under a finger that only touches it", async () => {
    await show(PROBLEM);
    await send("pointerover", badge(), { pointerType: "touch", relatedTarget: null });
    assert.equal(popup(), undefined);
    await send("pointerover", badge(), { pointerType: "mouse", relatedTarget: null });
    assert.equal(popup()?.text, PROBLEM.message);
    assert.ok(!keyboardIsOn(popup()), "the keyboard stays where it is");
    await press(badge());
    assert.ok(keyboardIsOn(popup()), "a press holds what the mouse has opened");
    await send("pointerout", badge(), { pointerType: "mouse", relatedTarget: null });
    assert.ok(popup());
  });

  it("closes on Escape and on a press elsewhere, and gives the keyboard back to what held it", async () => {
    await show(PROBLEM);
    const closings: Record<string, () => Promise<void>> = {
      Escape: () => send("keydown", popup()!, { key: "Escape" }),
      "a press elsewhere": () => send("pointerdown", page),
    };
    for (const [name, close] of Object.entries(closings)) {
      for (const holder of [badge(), tile()]) {
        holder.focus();
        await press(badge());
        assert.ok(keyboardIsOn(popup()), name);
        await close();
        assert.equal(popup(), undefined, name);
        assert.ok(keyboardIsOn(holder), name);
      }
    }
  });

  it("is a stop of Tab after its tile while the selection rests there, and no other time", async () => {
    await show(PROBLEM);
    const stops = () => [tile(), badge()].map((node) => node.attributes.get("tabindex"));
    assert.deepEqual(stops(), ["0", "0"]);
    const buttons = page.all("button");
    assert.ok(buttons.indexOf(tile()) < buttons.indexOf(badge()));
    await show(PROBLEM, {}, false);
    assert.deepEqual(stops(), ["-1", "-1"]);
  });

  describe("on a tile whose code does not compile", () => {
    it("runs what the host gives, with the picker closed first, and shows no pop-up", async () => {
      const order: string[] = [];
      disarm.mock.mockImplementation(() => order.push("picker closes"));
      const brokenTileAction = { label: "Show", run: () => order.push("host shows") };
      await show(BROKEN, { brokenTileAction });
      await press(badge());
      assert.deepEqual(order, ["picker closes", "host shows"]);
      assert.equal(popup(), undefined);
      const name = badge().attributes.get("aria-label")!;
      assert.ok(name.includes(BROKEN.message) && name.includes(brokenTileAction.label));
      assert.equal(arm.mock.callCount(), 0);
    });

    it("shows its message as any other where the host gives nothing", async () => {
      await show(BROKEN);
      await press(badge());
      assert.equal(popup()?.text, BROKEN.message);
      assert.equal(disarm.mock.callCount(), 0);
    });
  });

  it("does not run the host's action for another problem", async () => {
    const run = mock.fn();
    await show(PROBLEM, { brokenTileAction: { label: "Show", run } });
    await press(badge());
    assert.equal(run.mock.callCount(), 0);
    assert.ok(popup());
  });
});
