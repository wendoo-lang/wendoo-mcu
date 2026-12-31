/**
 * The name of a downloaded file, without its extension, for something a person
 * named `name`: each run of characters other than letters without accents, digits,
 * "-" and "_" becomes one "-". `fallback` where nothing is left.
 */
export function fileStemOf(name: string, fallback: string): string {
  return name.replace(/[^a-z0-9-_]+/gi, "-").replace(/^-+|-+$/g, "") || fallback;
}
