/**
 * Stands in for the shared brain editor's dialog, whose look and keys need a
 * browser: one element, which gives its host what the editor gives it, takes from
 * it whether it is covered, and has a button in place of a tile that opens the
 * tile picker. As the editor does, it closes the picker while it is covered. Import
 * this module after `test-only-one-react`, then the module under test with
 * `await import(...)`.
 */

import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, nextResolve) {
    const isDialog = specifier === "./BrainEditorDialog" && context.parentURL?.endsWith("/brain-editor/index.ts");
    return nextResolve(
      isDialog ? new URL("./test-only-brain-editor-dialog.ts", import.meta.url).href : specifier,
      context
    );
  },
});
