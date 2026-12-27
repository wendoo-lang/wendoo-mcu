import assert from "node:assert/strict";
import { test } from "node:test";
import { assistantProviders } from "./assistant-providers";

test("a model of the person's own is offered last, and only outside VS Code", () => {
  const ids = (isFolderMode: boolean): string[] => assistantProviders(isFolderMode).map(({ id }) => id);

  assert.deepEqual(ids(false), ["anthropic", "openai", "local"]);
  assert.deepEqual(ids(true), ["anthropic", "openai"]);
});

test("each provider reached with a key loads under the id it is listed by", async () => {
  for (const listed of assistantProviders(true)) {
    const { access, id } = await listed.load();
    assert.equal(id, listed.id);
    assert.equal(access.kind, "key");
  }
});
