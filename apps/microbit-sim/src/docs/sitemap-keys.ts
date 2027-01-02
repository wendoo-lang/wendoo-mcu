import { coreConceptDocs, coreTileDocs } from "@wendoo/core/docs";
import { MICROBIT_V2_TILE_DOCS } from "../../../../packages/wodal/src/targets/microbit-v2/wendoo/tile-docs";
import { conceptContent, patternContent } from "./_generated/en";

/**
 * Keys of the documentation pages the app's sitemap lists, by docs tab. The
 * build configuration loads this module in Node, where the built `@wendoo/wodal`
 * package cannot be imported.
 */
export const sitemapDocsKeys = {
  tiles: [...coreTileDocs, ...MICROBIT_V2_TILE_DOCS].map((tile) => tile.tileId),
  patterns: Object.keys(patternContent),
  concepts: [...Object.keys(conceptContent), ...coreConceptDocs.map((concept) => concept.id)],
};
