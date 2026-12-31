/**
 * Has the shared packages load this app's React in Node, as the app's bundle has
 * them do, so that a spec can render their components among the app's own. Import
 * this module first, then the module under test with `await import(...)`.
 */

import { registerHooks } from "node:module";

const REACT = /^react(-dom)?(\/|$)/;

registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(specifier, REACT.test(specifier) ? { ...context, parentURL: import.meta.url } : context);
  },
});
