/**
 * Has the menus, pop-overs and dialogs of the shared components stand open in
 * their place, without Radix's placement and animation, which need a browser. A
 * pressed entry closes its menu as in the app: the menu hears of it, and its
 * button gets the keyboard. Import this module first, after `test-only-one-react`,
 * then the module under test with `await import(...)`.
 */

import { registerHooks } from "node:module";

const STAND_INS = new URL("./test-only-popup-parts.ts", import.meta.url).href;
const STOOD_IN = /^@radix-ui\/react-(dropdown-menu|popover|dialog)$/;

registerHooks({
  resolve(specifier, context, nextResolve) {
    return STOOD_IN.test(specifier) ? nextResolve(STAND_INS, context) : nextResolve(specifier, context);
  },
});
