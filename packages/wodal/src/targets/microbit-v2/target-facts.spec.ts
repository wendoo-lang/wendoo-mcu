import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

/** The module a host imports to author for this target. */
const ENTRY = fileURLToPath(new URL("./target-facts.ts", import.meta.url));

describe("the target facts bundled for a browser", () => {
  test("load neither the rehearsal world nor the adapter that runs it", async () => {
    const built = await build({
      entryPoints: [ENTRY],
      bundle: true,
      platform: "browser",
      format: "esm",
      write: false,
      metafile: true,
      logLevel: "silent",
    });

    const loaded = Object.keys(built.metafile.inputs);
    assert.ok(loaded.some((path) => path.endsWith("_generated/tile-doc-content.ts")));
    assert.deepEqual(
      loaded.filter((path) => /\/rehearsal\/|\/rehearsal-adapter\./.test(path)),
      []
    );
  });
});
