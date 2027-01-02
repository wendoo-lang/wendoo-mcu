import type { UserTileMetadata } from "@wendoo/bridge-app";
import type { TileActionKind, WendooEnvironment } from "@wendoo/core/app";
import { mkActionTileId } from "@wendoo/core/app";
import type { ITileCatalog } from "@wendoo/core/brain";
import type { DocsConceptEntry, DocsRegistry, DocsTileEntry } from "@wendoo/docs";
import { buildDocsRegistry } from "@wendoo/docs";
import { conceptContent, patternContent } from "./_generated/en";
import {
  conceptOrder,
  conceptTags,
  conceptTitles,
  leadingConcepts,
  patternDocs,
  tileCategoryOverrides,
  tileDocContent,
  tileKindCategories,
  undocumentedTileIds,
  unlistedTileKinds,
} from "./manifest";

/** Docs category label for each tile-bearing user-action kind. */
const kUserTileDocCategories: Record<TileActionKind, string> = {
  sensor: "Sensors",
  actuator: "Actuators",
  shaper: "Shapers",
};

/** Maps compiled user-tile metadata to docs entries keyed by tile id. */
function buildUserTileDocEntries(metadata: readonly UserTileMetadata[]): DocsTileEntry[] {
  const entries: DocsTileEntry[] = [];
  for (const entry of metadata) {
    entries.push({
      tileId: mkActionTileId(entry.kind, entry.key),
      tags: entry.tags ? [...entry.tags] : [],
      category: kUserTileDocCategories[entry.kind],
      content: entry.docsMarkdown ?? "",
    });
  }
  return entries;
}

/**
 * Derives docs entries for the visible host catalog tiles. Skips hidden and
 * deprecated tiles, tiles for which `isDocumented` reports an existing entry,
 * curated exclusions, and tiles of kinds with neither a docs category nor a
 * place among the unlisted ones.
 */
function buildHostTileDocEntries(catalog: ITileCatalog, isDocumented: (tileId: string) => boolean): DocsTileEntry[] {
  const entries: DocsTileEntry[] = [];
  const all = catalog.getAll();
  for (let i = 0; i < all.size(); i++) {
    const tileDef = all.get(i)!;
    if (tileDef.hidden || tileDef.deprecated) {
      continue;
    }
    if (isDocumented(tileDef.tileId) || undocumentedTileIds.has(tileDef.tileId)) {
      continue;
    }
    const category = tileCategoryOverrides[tileDef.tileId] ?? tileKindCategories[tileDef.kind];
    if (!category && !unlistedTileKinds.has(tileDef.kind)) {
      continue;
    }
    entries.push({
      tileId: tileDef.tileId,
      tags: [],
      category,
      content: tileDocContent[tileDef.tileId] ?? "",
    });
  }
  return entries;
}

/** Builds the docs entry for the app concept page with the given id. */
function conceptEntry(id: string): DocsConceptEntry {
  return {
    id,
    title: conceptTitles[id] ?? id,
    tags: conceptTags[id] ?? [],
    content: conceptContent[id],
  };
}

/**
 * Builds the docs registry for the micro:bit simulator: the core docs, the
 * app's pattern and concept pages, entries derived from the environment's
 * visible host catalog tiles, and entries for the project's compiled user
 * tiles. Host tiles without markdown content yet register with empty content
 * and render the sidebar's no-documentation fallback.
 */
export function createMicrobitDocsRegistry(
  env: WendooEnvironment,
  userTileMetadata: readonly UserTileMetadata[] | undefined
): DocsRegistry {
  const registry = buildDocsRegistry({
    leadingConcepts: leadingConcepts.map(conceptEntry),
    appPatterns: { meta: patternDocs, content: patternContent },
  });
  const otherConcepts = Object.keys(conceptContent).filter(
    (id) => !leadingConcepts.includes(id) && !conceptOrder.includes(id)
  );
  registry.register({ concepts: [...conceptOrder, ...otherConcepts].map(conceptEntry) });
  const hostTileEntries = buildHostTileDocEntries(env.brainServices.edit.tiles, (tileId) => registry.tiles.has(tileId));
  if (hostTileEntries.length > 0) {
    registry.register({ tiles: hostTileEntries });
  }
  const userTileEntries = buildUserTileDocEntries(userTileMetadata ?? []);
  if (userTileEntries.length > 0) {
    registry.register({ tiles: userTileEntries });
  }
  return registry;
}

/** Tile catalog that resolves a tile id across every catalog the environment registers. */
export function createDocsTileCatalog(env: WendooEnvironment): ITileCatalog {
  return {
    get: (tileId: string) => {
      for (const catalog of env.tileCatalogs()) {
        const def = catalog.get(tileId);
        if (def) {
          return def;
        }
      }
      return undefined;
    },
  } as ITileCatalog;
}
