import type { ComponentProps } from "react";
import { WendooLogotype } from "../WendooLogo";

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
      className={`relative isolate flex min-h-0 min-w-0 flex-col bg-band bg-[linear-gradient(var(--color-band-grid)_1px,transparent_1px),linear-gradient(90deg,var(--color-band-grid)_1px,transparent_1px)] bg-size-[40px_40px] text-band-foreground ${className}`}
    >
      <WendooLogotype
        className={`pointer-events-none absolute bottom-5 left-6 -z-10 h-7.5 w-auto text-white/24 ${logoClassName}`}
      />
      {children}
    </section>
  );
}
