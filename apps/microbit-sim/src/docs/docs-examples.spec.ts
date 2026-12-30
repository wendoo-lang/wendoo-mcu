/**
 * Sweeps the documentation this app and its target ship: every rule drawn on a
 * page builds into a running brain, and every tile or concept a page names has
 * a page.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { collectBrainErrorDiagnostics } from "@wendoo/bridge-app";
import { List } from "@wendoo/core";
import { BrainDef, type BrainPageDef, type BrainRuleDef } from "@wendoo/core/brain/model";
import type { TileCatalog } from "@wendoo/core/brain/tiles";
import {
  type BrainFenceRule,
  brainFenceRuleTrigger,
  type ParsedFenceRules,
  parseBrainFence,
  resolveBrainFenceTiles,
} from "@wendoo/docs/brain-fence";
import { createMicroBitV2Environment } from "@wendoo/wodal/targets/microbit-v2";
import { conceptContent, patternContent } from "./_generated/en";
import { createDocsTileCatalog, createMicrobitDocsRegistry } from "./docs-registry";
import { tileDocContent } from "./manifest";

const env = createMicroBitV2Environment();
const tileCatalog = createDocsTileCatalog(env);

/** Every page by the name a failure reports it under, with a tile page's `${tileId}` filled in. */
const pages: ReadonlyMap<string, string> = new Map([
  ...Object.entries(tileDocContent).map(
    ([tileId, content]) => [tileId, content.replace(/\$\{tileId\}/g, tileId)] as const
  ),
  ...Object.entries({ ...patternContent, ...conceptContent }),
]);

/** The bodies of the `brain` fences of `content`, in page order. */
function brainFences(content: string): string[] {
  return [...content.matchAll(/^```brain\b[^\n]*\n([\s\S]*?)^```/gm)].map((match) => match[1]!);
}

/** The brain that holds the rules of one fence, asserting that every tile they name exists. */
function brainOf({ rules, catalogEntries }: ParsedFenceRules): BrainDef {
  const brainDef = BrainDef.emptyBrainDef(env.brainServices, "documentation example");
  const catalog = brainDef.catalog() as TileCatalog;
  catalog.deserializeJson(List.from(catalogEntries), env.brainServices);
  const page = brainDef.pages().get(0) as BrainPageDef;
  const fill = (target: BrainRuleDef, rule: BrainFenceRule): void => {
    target.setTrigger(brainFenceRuleTrigger(rule));
    for (const [side, tileIds] of [
      [target.when(), rule.when ?? []],
      [target.do(), rule.do ?? []],
    ] as const) {
      const tiles = resolveBrainFenceTiles(tileIds, tileCatalog, catalog);
      assert.deepEqual(
        tiles.map((tile) => tile.tileId),
        tileIds
      );
      for (const tile of tiles) side.appendTile(tile);
    }
    for (const child of rule.children ?? []) fill(target.appendNewRule(), child);
  };
  const firstRule = page.children().get(0) as BrainRuleDef | undefined;
  assert.ok(firstRule, "a new brain opens with one rule");
  rules.forEach((rule, index) => {
    fill(index === 0 ? firstRule : page.appendNewRule(), rule);
  });
  return brainDef;
}

/** What keeps a brain from building as it is written, empty for a brain that does. */
function problemsOf(brainDef: BrainDef): string[] {
  brainDef.typecheck();
  const problems = collectBrainErrorDiagnostics(brainDef).map(({ message }) => message);
  return env.linkBrain(brainDef).program ? problems : [...problems, "no program"];
}

describe("the documentation pages", () => {
  test("every rule they draw builds into a running brain", () => {
    let built = 0;
    for (const [name, content] of pages) {
      for (const json of brainFences(content)) {
        const parsed = parseBrainFence(json);
        assert.ok(parsed, `${name} holds a fence that does not parse`);
        if (parsed.kind !== "rules") continue;
        assert.deepEqual(problemsOf(brainOf(parsed)), [], `an example on ${name} does not build:\n${json}`);
        built += 1;
      }
    }
    assert.ok(built > 0);
  });

  test("a rule whose tiles do not fit together counts as one that does not build", () => {
    const misfit = { do: ["tile.actuator->microbit-v2.display-clear", "tile.literal->struct:<Image>->heart"] };
    assert.notDeepEqual(problemsOf(brainOf({ kind: "rules", rules: [misfit], catalogEntries: [] })), []);
  });

  test("every tile and concept they name has a page", () => {
    const registry = createMicrobitDocsRegistry(env, []);
    const unknown: string[] = [];
    for (const [name, content] of pages) {
      for (const [, kind, id] of content.matchAll(/`(tile|concept):([^`]+)`/g)) {
        const isKnown = kind === "tile" ? registry.tiles.has(id!) : registry.concepts.has(id!);
        if (!isKnown) unknown.push(`${name}: ${kind}:${id}`);
      }
    }
    assert.deepEqual(unknown, []);
  });
});
