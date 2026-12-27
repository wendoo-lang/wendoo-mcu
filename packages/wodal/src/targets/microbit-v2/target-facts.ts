import type { TargetFacts, TargetManifest } from "@wendoo/assistant-bridge";
import { pairTileDocs } from "@wendoo/assistant-bridge";
import { getWodalDeviceProfile, WodalDeviceProfileId } from "../../wendoo/device-profile";
import { createWodalSharedModule } from "../../wendoo/shared-module";
import { MICROBIT_V2_TILE_DOC_CONTENT } from "./wendoo/_generated/tile-doc-content";
import { MICROBIT_V2_TILE_DOCS } from "./wendoo/tile-docs";

const MANIFEST: TargetManifest = {
  target: "a pocket computer with a 5x5 LED screen, two buttons, and a handful of senses",
  thing: "their device",
  provides: [
    "The device can feel its two front buttons and its touch logo, and can tell how bright the room is and how warm it is.",
    "The device can feel how it is being moved: shaken, tilted, turned face up or face down, or dropped.",
    "The device can light pixels on its screen, show pictures and scrolling text, and play sounds.",
    "The device can send and receive radio messages to and from other devices on the same group.",
  ],
};

/**
 * The English documentation this target ships for its own tiles, as raw
 * markdown keyed by tile id. Throws when the manifest and the shipped content
 * disagree: every manifest entry must resolve to shipped content, and every
 * shipped file must be named by an entry.
 */
function tileDocs(): ReadonlyMap<string, string> {
  const docs = pairTileDocs(MICROBIT_V2_TILE_DOC_CONTENT, MICROBIT_V2_TILE_DOCS);

  const unresolved = MICROBIT_V2_TILE_DOCS.filter((entry) => !docs.has(entry.tileId)).map((entry) => entry.contentKey);
  const unmapped = Object.keys(MICROBIT_V2_TILE_DOC_CONTENT).filter(
    (key) => !MICROBIT_V2_TILE_DOCS.some((entry) => entry.contentKey === key)
  );
  if (unresolved.length > 0 || unmapped.length > 0) {
    throw new Error(
      "the shipped tile documentation does not pair with the tile doc manifest: " +
        `${unresolved.length} entries name no content (${unresolved.join(", ")}), ` +
        `${unmapped.length} files are named by no entry (${unmapped.join(", ")})`
    );
  }
  return docs;
}

/** What an assistant has to know of the micro:bit v2 to author brains for it. */
export const microBitV2TargetFacts: TargetFacts = {
  manifest: () => MANIFEST,
  modules: () => [
    createWodalSharedModule(),
    getWodalDeviceProfile(WodalDeviceProfileId.MICROBIT_V2).createWendooModule(),
  ],
  tileDocs,
};
