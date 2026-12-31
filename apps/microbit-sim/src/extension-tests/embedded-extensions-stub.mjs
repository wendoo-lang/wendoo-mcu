/**
 * Headless stand-in for the Vite-provided `virtual:wendoo-embedded-extensions`
 * module. Specs that load app modules importing the virtual bundle map the
 * specifier here through a `node:module` resolve hook; the bundle is empty
 * because most of those specs assemble their own embed record and never read the
 * app-bundled one. A spec that runs the app on bundled libraries pushes them onto
 * it before it loads the store.
 */
export default [];
