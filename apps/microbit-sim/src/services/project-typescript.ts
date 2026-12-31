/** Whether some path of `paths` is a TypeScript file. Declaration files do not count. */
export function holdsTypeScript(paths: Iterable<string>): boolean {
  return [...paths].some((path) => path.endsWith(".ts") && !path.endsWith(".d.ts"));
}
