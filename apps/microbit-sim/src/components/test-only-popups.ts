/**
 * Has the menus and dialogs of the shared components stand open in their place,
 * and the pop-overs in theirs while they are open, without Radix's placement and
 * animation, which need a browser. A pressed entry closes its menu as in the app:
 * the menu hears of it, and its button gets the keyboard. Import this module first, after `test-only-one-react`,
 * then the module under test with `await import(...)`.
 */

import { registerHooks } from "node:module";

const STAND_INS = new Map([
  ["@radix-ui/react-dropdown-menu", "./test-only-popup-parts.ts"],
  ["@radix-ui/react-dialog", "./test-only-popup-parts.ts"],
  ["@radix-ui/react-popover", "./test-only-popover-parts.ts"],
]);

registerHooks({
  resolve(specifier, context, nextResolve) {
    const standIn = STAND_INS.get(specifier);
    return nextResolve(standIn ? new URL(standIn, import.meta.url).href : specifier, context);
  },
});
