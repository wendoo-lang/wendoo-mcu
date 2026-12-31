import { fileURLToPath } from "node:url";
import type { EmbeddedExtension } from "@wendoo/bridge-app";
import { buildEmbeddedExtensionFromDir } from "@wendoo/bridge-app/node";
import {
  CODAL_LIB_COORDINATE,
  CORE_LIB_COORDINATE,
  MICROBIT_V2_LIB_COORDINATE,
  MICROBIT_V2_TARGET_COORDINATE,
} from "./microbit-extension-coordinates";

const dirOf = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/**
 * Puts the target library the app bundles, with the libraries it stands on, in
 * the stub bundle of `test-only-vite-modules`, so that a spec can compile
 * TypeScript tiles in the store. Call it after importing that module, and before
 * the store is loaded.
 */
export async function embedTargetLibrary(): Promise<void> {
  const embeddedExtensions = (await import("virtual:wendoo-embedded-extensions")).default as EmbeddedExtension[];
  embeddedExtensions.push(
    buildEmbeddedExtensionFromDir(dirOf("../.."), MICROBIT_V2_TARGET_COORDINATE, "target"),
    buildEmbeddedExtensionFromDir(
      dirOf("../../../../packages/wodal/targets/microbit-v2/lib"),
      MICROBIT_V2_LIB_COORDINATE
    ),
    buildEmbeddedExtensionFromDir(dirOf("../../../../packages/wodal/lib"), CODAL_LIB_COORDINATE),
    buildEmbeddedExtensionFromDir(dirOf("../../../../external/wendoo-lang/packages/core/lib"), CORE_LIB_COORDINATE)
  );
}
