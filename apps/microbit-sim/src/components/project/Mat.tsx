import { WendooLogo } from "@wendoo/ui";
import type { ComponentProps } from "react";

/** The teal ground with its grid that the micro:bits of the open project stand on, and the logo at its lower left behind `children`. */
export function Mat({
  className = "",
  logoClassName = "",
  children,
  ...props
}: ComponentProps<"section"> & { logoClassName?: string }) {
  return (
    <section
      {...props}
      className={`relative isolate flex min-h-0 min-w-0 flex-col bg-mat text-band-foreground ${className}`}
    >
      <WendooLogo
        variant="one-color"
        className={`pointer-events-none absolute bottom-5 left-6 -z-10 h-6.5 w-auto text-white/24 ${logoClassName}`}
      />
      {children}
    </section>
  );
}
