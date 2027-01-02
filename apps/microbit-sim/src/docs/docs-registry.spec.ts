import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { BrainTileModifierDef, CoreHostActions, mkShaperTileId, type WendooEnvironment } from "@wendoo/core/app";
import type { IBrainTileDef } from "@wendoo/core/brain";
import { coreConceptDocs } from "@wendoo/core/docs";
import { createMicroBitV2Environment } from "@wendoo/wodal/targets/microbit-v2";
import { conceptContent, patternContent, tileContent } from "./_generated/en";
import { createMicrobitDocsRegistry } from "./docs-registry";
import {
  conceptOrder,
  leadingConcepts,
  patternDocs,
  tileCategoryOverrides,
  tileDocContent,
  tileKindCategories,
  undocumentedTileIds,
} from "./manifest";

/** Directory holding the English host tile documentation, relative to this module. */
const TILE_CONTENT_DIR = "../../../../packages/wodal/targets/microbit-v2/docs/en/tiles/";

/**
 * Individual tiles with no docs entry of their own. The boolean/nil value
 * literals are covered by the Literals concept page that the sidebar redirects
 * literal tiles to.
 */
const EXCLUDED_TILE_IDS = [
  "tile.literal->boolean:<boolean>->true",
  "tile.literal->boolean:<boolean>->false",
  "tile.literal->nil:<nil>->nil",
];

/** The core shapers. */
const CORE_SHAPERS = [
  CoreHostActions.Once,
  CoreHostActions.Threshold,
  CoreHostActions.Count,
  CoreHostActions.Invert,
  CoreHostActions.Latch,
  CoreHostActions.Toggle,
  CoreHostActions.Nth,
  CoreHostActions.Sustained,
  CoreHostActions.Linger,
  CoreHostActions.Cooldown,
  CoreHostActions.Mapped,
  CoreHostActions.Changed,
  CoreHostActions.Smoothed,
  CoreHostActions.Ramp,
];

/**
 * Every catalog tile of the given environment that the tile picker can offer.
 * Hidden and deprecated tiles are excluded, matching the suggestion engine's
 * filtering.
 */
function visibleCatalogTiles(env: WendooEnvironment): IBrainTileDef[] {
  const tiles: IBrainTileDef[] = [];
  for (const catalog of env.tileCatalogs()) {
    const all = catalog.getAll();
    for (let i = 0; i < all.size(); i++) {
      const tileDef = all.get(i)!;
      if (tileDef.hidden || tileDef.deprecated) {
        continue;
      }
      tiles.push(tileDef);
    }
  }
  return tiles;
}

describe("microbit-sim docs registry", () => {
  test("the visible catalog tiles without a docs entry are exactly the stated exclusions", () => {
    const env = createMicroBitV2Environment();
    const registry = createMicrobitDocsRegistry(env, []);
    const undocumented = visibleCatalogTiles(env)
      .filter((tileDef) => !registry.tiles.has(tileDef.tileId))
      .map((tileDef) => tileDef.tileId)
      .sort();
    assert.deepEqual(undocumented, [...EXCLUDED_TILE_IDS].sort());
  });

  test("the output tiles' pages are in no list", () => {
    const env = createMicroBitV2Environment();
    const registry = createMicrobitDocsRegistry(env, []);
    const outputs = visibleCatalogTiles(env).filter((tileDef) => tileDef.kind === "output");
    assert.ok(outputs.length > 0);
    for (const { tileId } of outputs) {
      assert.equal(registry.tiles.get(tileId)?.category, undefined, tileId);
    }
  });

  test("every curation entry targets a shipped visible catalog tile", () => {
    const env = createMicroBitV2Environment();
    const shippedTileIds = new Set(visibleCatalogTiles(env).map((tileDef) => tileDef.tileId));
    const curatedTileIds = [
      ...undocumentedTileIds,
      ...Object.keys(tileCategoryOverrides),
      ...Object.keys(tileDocContent),
    ];
    const stale = curatedTileIds.filter((tileId) => !shippedTileIds.has(tileId));
    assert.deepEqual(stale, [], `curation entries without a shipped catalog tile: ${stale.join(", ")}`);
  });

  test("every visible catalog tile resolves docs content or is a declared exclusion", () => {
    const env = createMicroBitV2Environment();
    const registry = createMicrobitDocsRegistry(env, []);
    const contentless = visibleCatalogTiles(env)
      .map((tileDef) => tileDef.tileId)
      .filter((tileId) => (registry.tiles.get(tileId)?.content ?? "").trim() === "")
      .sort();
    assert.deepEqual(contentless, [...EXCLUDED_TILE_IDS].sort());
  });

  test("every core shaper tile has a docs entry with content", () => {
    const registry = createMicrobitDocsRegistry(createMicroBitV2Environment(), []);
    for (const shaper of CORE_SHAPERS) {
      const entry = registry.tiles.get(mkShaperTileId(shaper.key));
      assert.ok(entry, `shaper '${shaper.key}' should have a docs entry`);
      assert.equal(entry.category, tileKindCategories.shaper);
      assert.notEqual(entry.content.trim(), "", `shaper '${shaper.key}' should resolve markdown content`);
    }
  });

  test("the generated content module matches the markdown files on disk", () => {
    const readMarkdownDir = (dir: string): Record<string, string> => {
      const fromDisk: Record<string, string> = {};
      for (const file of fs.readdirSync(dir).sort()) {
        if (!file.endsWith(".md")) {
          continue;
        }
        fromDisk[file.slice(0, -3)] = fs.readFileSync(path.join(dir, file), "utf-8");
      }
      return fromDisk;
    };
    const readAppContentDir = (subdir: string): Record<string, string> =>
      readMarkdownDir(fileURLToPath(new URL(`./content/en/${subdir}`, import.meta.url)));
    assert.deepEqual(
      tileContent,
      readMarkdownDir(fileURLToPath(new URL(TILE_CONTENT_DIR, import.meta.url))),
      "run `npm run generate:docs` after editing the wodal microbit-v2 tile docs"
    );
    assert.deepEqual(
      patternContent,
      readAppContentDir("patterns"),
      "run `npm run generate:docs` after editing content/en/patterns"
    );
    assert.deepEqual(
      conceptContent,
      readAppContentDir("concepts"),
      "run `npm run generate:docs` after editing content/en/concepts"
    );
  });

  test("the core concepts come between the app's leading concepts and its other ones", () => {
    const registry = createMicrobitDocsRegistry(createMicroBitV2Environment(), []);
    const expected = [...leadingConcepts, ...coreConceptDocs.map((meta) => meta.id), ...conceptOrder];
    assert.deepEqual([...registry.concepts.keys()], expected);
  });

  test("every pattern doc entry registers with non-empty content", () => {
    const env = createMicroBitV2Environment();
    const registry = createMicrobitDocsRegistry(env, []);
    for (const meta of patternDocs) {
      const entry = registry.patterns.get(meta.id);
      assert.ok(entry, `pattern '${meta.id}' should register`);
      assert.notEqual(entry.content.trim(), "", `pattern '${meta.id}' should resolve markdown content`);
    }
  });

  test("a tile added to the host catalog gets a docs entry with a kind-derived category", () => {
    const env = createMicroBitV2Environment();
    const added = new BrainTileModifierDef("microbit-v2.docs-spec-added");
    env.brainServices.edit.tiles.add(added);
    const registry = createMicrobitDocsRegistry(env, []);
    const entry = registry.tiles.get(added.tileId);
    assert.ok(entry, "the added catalog tile should get a derived docs entry");
    assert.equal(entry.category, tileKindCategories.modifier);
  });
});
