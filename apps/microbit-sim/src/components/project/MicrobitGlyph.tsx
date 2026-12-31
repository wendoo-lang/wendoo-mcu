/** A micro:bit in a few lines, in the color of the text around it. */
export function MicrobitGlyph() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" />
      <path d="M6.8 11.5h.1M17.1 11.5h.1M10.5 9h3M10.5 13h3M7 20v-3M12 20v-3M17 20v-3" />
    </svg>
  );
}
