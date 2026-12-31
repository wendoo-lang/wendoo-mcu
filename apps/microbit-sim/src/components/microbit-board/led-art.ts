/**
 * The brightness of the 25 LEDs of a display, 0 (unlit) or 255 (full), row by
 * row from the top left. `art` is a word for each row: `#` is a lit LED, `.` an unlit one.
 */
export function ledsOfArt(art: string): readonly number[] {
  return art.split(" ").flatMap((row) => [...row].map((led) => (led === "#" ? 255 : 0)));
}
