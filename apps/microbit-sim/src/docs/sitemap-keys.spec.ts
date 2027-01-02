import assert from "node:assert/strict";
import { test } from "node:test";
import { createMicroBitV2Environment } from "@wendoo/wodal/targets/microbit-v2";
import { createMicrobitDocsRegistry } from "./docs-registry";
import { sitemapDocsKeys } from "./sitemap-keys";

test("the sitemap lists exactly the docs pages that have content", () => {
  const registry = createMicrobitDocsRegistry(createMicroBitV2Environment(), []);
  for (const tab of ["tiles", "patterns", "concepts"] as const) {
    const written = [...registry[tab]].filter(([, entry]) => entry.content !== "").map(([key]) => key);
    assert.deepEqual([...sitemapDocsKeys[tab]].sort(), written.sort(), tab);
  }
});
