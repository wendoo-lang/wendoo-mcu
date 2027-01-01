# Spec: display

The micro:bit display feature across the surfaces it is exposed through: the **draw family**
(display text + draw image, tiles + the Device-API `drawImage`), the per-pixel **Device API**
(`ctx.microbit.display`, see the Device API section), the `Image` type, and the
Simulator image editors. The cross-cutting `ctx.microbit.*` conventions + registry index live in
`docs/specs/microbit-context.md`.

A device's display is a single shared pixel grid. This spec is the home for the **family of
functions that put content on it** - their shared arbitration model, the async-draw pattern they
follow, and the `Image` type they consume. The family model and `Image` type are
**target-agnostic**; how a pixel value is interpreted and how big the display is are **defined by
the target** (see Target parameterization). The first - and currently only - target is
micro:bit-v2, specified in its own section. The first members are **display text** and **draw
image**. Per-pixel reads/writes are the the Device API (below).

This is an evolving family spec; the settled design is below, with unresolved items collected under
**Open questions** at the end.

## Target parameterization

The cross-target parts of this spec - the draw-family model, the display lease, the async-draw
pattern, and the `Image` structure - do not assume a pixel meaning or a display size. Two things
are **the target's to define**, not this layer's:

- **Display dimensions.** The target provides the display width and height. Draw functions and
  `Image` sizing read them; this spec hardcodes no size.
- **Pixel-value interpretation.** A pixel is an integer. What it *means*, its valid range, and
  how an out-of-range value narrows are the target's. On micro:bit a pixel is a grayscale
  brightness; another target may interpret it as a palette index or a packed color.
- **Editor presentation (Simulator, off the parity path).** How a stored pixel byte is shown in an
  image editor, and which values are paintable, are the target's. The editor is one general palette
  pixel editor driven by a **target-provided descriptor**: a `renderPixel(value 0..255) -> color`
  total function (micro:bit = a black->red brightness gradient; a palette target = `palette[value]`)
  and an `editPalette` of selectable `{ value, swatch }` entries (micro:bit = 2 entries `{0, 255}`,
  presented as click-to-toggle; a 16-color target = its 16 custom colors, painted as the current
  selection). The render palette and the edit palette are independent: `renderPixel` covers the full
  storable range (so a brightness authored in a literal still displays), while `editPalette` may be a
  subset (binary today; a brightness ramp later) with no model change. micro:bit is thus the
  degenerate (2-swatch) case of the same editor a palette target uses.

The cross-target layer therefore treats pixel values as **opaque integers** and reads the
display dimensions from the target. The seam exists so a different display - for example a
larger, palette-based Arcade screen (a small jump from micro:bit) - can be added without changing
the family model or the `Image` type. The Arcade screen is that second consumer, realized as an
**attached peripheral display on the same micro:bit-v2 target** (`docs/specs/arcade-shield.md`):
it reuses the `Image` type and the editor descriptor seam with a palette-index interpretation.
Only the micro:bit-v2 grayscale interpretation is specified in this file.

## The display as a shared resource

- Each display is a single shared pixel grid of target-provided dimensions, with
  target-interpreted pixel values (see Target parameterization). A device may present more than
  one display: the onboard matrix and an attached shield screen (`docs/specs/arcade-shield.md`)
  are **distinct displays** - each has its own draw surface and its own arbitration; a lease on
  one never gates the other.
- The display holds whatever was last drawn; a draw persists until the next draw overwrites it.
  There is no implicit clear.
- Draw functions come in two stances:
  - **Instantaneous** - a write with no duration (a per-pixel poke, or a full-frame paste with
    no hold). A sync host-function. `setPixelValue` (the Device API) is the example.
  - **Temporal** - a draw that holds the display for a stated duration. An async dispatch +
    `AWAIT`; the dispatching fiber parks until it completes. It reaches the runtime as op 45
    `HOST_ACTION_CALL_ASYNC` from a tile / brain action, or as op 41 `HOST_CALL_ASYNC`
    from the Device-API host-function (`ctx.microbit.display.drawImage`); both return an awaited
    handle and share the same lease.

## Surfaces

The display family is delivered on the three standard surfaces:

- **Tiles.** The draw actuators (`display text`, `draw image`), a
  **`create an image`** factory tile that opens the image editor and produces an `Image` value,
  and **built-in image literal tiles** (a target-defined icon set - see the micro:bit section).
- **Device API.** `ctx.microbit.display` (registry: `microbit-context.md`)
  gains `drawImage(image)` alongside the existing per-pixel reads/writes. The `Image` type, the
  `image(...)` literal builder, and the built-in icons (as named `Image` constants) are delivered to
  TS user code through a **target-injected TS stdlib** - ordinary source compiled with the user's
  program, not compiler-folded constants (the compiler stays target-unaware). The same facility can
  later carry a shared, target-agnostic core stdlib.
- **Simulator (image editing).** An image editor for the `Image` value, in both authoring
  environments: in the brain editor, the `create an image` **image factory** (a custom literal
  editor); in VS Code for Web, a **CodeLens** over image literals that opens a webview image
  editor (see Image editing in VS Code for Web). Both edit the same `Image`; both are editor-only
  - the compiled `Image` value is on the parity path, the editor UI is not.

## Device API (`ctx.microbit.display`)

The `ctx.microbit.display` host-function surface (TS user code) - the lower-level device API to the
display, tracking the device / `PixelDisplayPort` shape rather than the tile semantics.

| `ctx.microbit.display.*` | Returns | Notes |
| ------------------------ | ------- | ----- |
| `setPixelValue(x, y, brightness)` | void | instantaneous per-pixel write (sync; **not gated by the display lease**) |
| `getPixelValue(x, y)` | number | per-pixel read (sync) |
| `clear()` | void | **cancels any active display lease** (preempts an in-flight scroll/draw, resolving its awaiting rule) **and zeros all LEDs** (sync; emits `port display clear`) |
| `drawImage(image, options?)` | `Promise<void>` | the awaited (op 41) draw actuator - see Member: draw image (same lease as the `draw image` tile). `options` is a `DrawImageOptions` bag `{ duration?, immediately?, inBackground? }`: `duration` in seconds (default 1 s, `0` = fire-and-forget with no lease); `immediately` preempts the current display lease at dispatch; `inBackground` keeps the draw's lease but resolves the call at dispatch (distinct from `duration` `0`, which takes no lease) |
| `scrollText(text, options?)` | `Promise<void>` | the awaited (op 41) scroll actuator - scrolls `text` across the display over its computed duration (same lease as the `display text` tile). `options` is a `ScrollTextOptions` bag `{ immediately?, inBackground? }`: `immediately` preempts the current display lease at dispatch; `inBackground` keeps the scroll's lease but resolves the call at dispatch |

- The temporal Device-API actuators (`drawImage`, `scrollText`) take an optional per-method
  options bag (`DrawImageOptions` / `ScrollTextOptions`) carrying `immediately?` and
  `inBackground?` (and, for `DrawImageOptions`, `duration?`), realizing the same two lease
  behaviors as the tile modifiers (see Arbitration): `immediately` preempts the held lease at
  dispatch, and `inBackground` keeps the operation's lease but resolves the call at dispatch so
  the caller continues without awaiting it. For `drawImage`, `inBackground` (lease kept, await
  skipped) is distinct from `duration` `0` (no lease at all).
- The Device-API host-fn ids + the `Image` / draw-image ids are in the micro:bit-v2 target section.

## Arbitration: the display lease

A draw with a positive duration acquires a **lease** on the display for that duration. The lease
is the arbitration mechanism when more than one rule wants the display.

- The lease is a **target-layer concept resolved against VM tick time** - deterministic and
  parity-matchable - **not** a device-driver busy/animation state. Completion is a pure function
  of the draw's inputs (each member defines its formula), settled in the host-loop drain when VM
  tick time reaches it. A device-driver animation-complete event is never the completion signal
  (it is non-deterministic and, on micro:bit's CODAL, does not reliably fire on hardware).
- The dispatching rule `AWAIT`s the lease and resumes on the first `think()` past completion;
  while parked it does not re-fire. A rule with a button or gesture tile in its own WHEN that nothing
  waits for does not park: its picture or text holds the lease while the rule is checked again, so a
  new press starts it again. Which rules those are: "Rules that do not wait" in
  `external/wendoo-lang/docs/specs/rule-triggers.md`.
- **A draw of a rule that is new takes the display.** When the calling rule is new in this think, its
  scroll or draw preempts the held lease exactly as the `immediately` modifier does (below), from a
  tile and from the Device API alike. Which rules are new is the runtime's to say: see "Rule newness"
  in `external/wendoo-lang/docs/specs/contracts/vm-contract.md`. Of two new rules in one think the
  later one in the page's order is seen. Code outside every rule (a System) is never new.
  The body of an `async` TypeScript tile starts in the think after its rule fired and is as new as the
  rule was then: its first draw takes the display, and one after an await into a later think does not.
- **Any other draw dispatched while a lease is held is silently dropped**: its paste is discarded (the
  display is unchanged), and its handle resolves immediately, so the dispatching fiber continues
  without blocking or erroring. There is no queue or serialization, and the loser does not
  acquire or extend the lease.
- **The `immediately` modifier preempts the lease.** A scroll or draw carrying the `immediately`
  modifier (a tile on the actuator) cancels the held lease before running: the preempted
  operation's handle is resolved (its awaiting rule resumes as if it had finished, never faulting)
  and the modified operation takes the display at once. On device the preempt also stops CODAL's
  in-flight scroll animation; CODAL's animation code holds no locks and runs on the cooperative
  scheduler, so stopping and restarting it within one `think()` is race-free.
- **The `in background` modifier returns without awaiting the lease.** A scroll or draw carrying the
  `in background` modifier (a tile on the actuator) acquires the lease and runs exactly as a normal
  temporal draw - the display holds for the full duration, animates, blocks concurrent draws, and
  persists - but the dispatching rule does **not** park: its handle is resolved at dispatch, so the
  rule continues in the same round while the lease expires on VM tick time in the background. The
  lease still governs arbitration while it is held; only the issuing
  rule's await is skipped. It **composes with `immediately`**: the held lease is preempted, the new
  lease is acquired, and then the rule resolves at dispatch (preempt -> dispatch -> resolve). On a
  zero-duration or dropped draw - which already resolve at dispatch - it has no additional effect.
- **`clear()` cancels the lease and blanks the display.** `ctx.microbit.display.clear()` preempts any
  held lease (the in-flight scroll/draw's awaiting rule resumes as if finished, never faulting - the same
  preempt path as the `immediately` modifier) and then zeros all LEDs. It is the explicit way to stop an
  in-flight animation and blank the display; a `clear()` with no lease held just zeros the LEDs.
- **The `clear display` tile waits its turn.** From a rule that is new in this think it does what
  `clear()` does; from any other rule it does nothing while a lease is held.
- The lease spans the **whole temporal family**: a scroll lease blocks a draw-image and vice
  versa, because they share one physical display.
- A **zero-duration draw takes no lease** - it paints and completes immediately (see draw image).
- **Instantaneous writes (`setPixelValue`) are not gated by the lease** - they apply immediately,
  on device and in the sim.
- The lease governs the await and the arbitration; it does **not** auto-clear the display when it
  expires. The drawn content persists until the next draw.

Because rule execution order within a round is deterministic, arbitration is deterministic: a
positive-duration draw that finds the display free acquires the lease; of the draws dispatched during
the lease, in round order, one of a new rule or with `immediately` takes it over and any other is
silently dropped (it completes immediately with its paste discarded).

## Async-draw pattern (shared by all temporal members)

- Dispatched as op 45 `HOST_ACTION_CALL_ASYNC` (a tile / brain action) or op 41
  `HOST_CALL_ASYNC` (the Device-API host-function), each returning a handle the dispatcher `AWAIT`s -
  the same machinery as `pause`. (A handle resolved at dispatch does not suspend the fiber, which is
  what makes a zero-duration or dropped draw fire-and-forget.)
- The visible effect is produced per the member's nature (an animation across the duration, or a
  one-shot paste held for the duration). On device this maps to a target driver call; in the sim
  to the wodal display model; the two are byte-matched via the observable trace.
- Completion = the member's formula vs VM tick time. The device-driver completion event is not
  used. A temporal draw consumes an async handle from the profile's `maxHandles` budget (a
  runtime guard, never a pool size).

## Member: display text

- An async actuator placed in `do`. One optional, anonymous **String** to show on the
  display. When the text slot is absent, it falls back to the rule's **WHEN-side result** (the value the
  WHEN side left on the stack, captured into the reserved `__whenResult` rule variable at
  `WHEN_END`): a Number is formatted to text, a String is used as-is, and any other value (boolean,
  nil, container) shows the **target default string**. (A rule with no WHEN condition captures no
  result; the fallback then reads the nearest enclosing rule's WHEN result, or the target default
  when there is none - so a top-level unconditional rule takes the default path, while an
  unconditional child rule shows its parent's WHEN result.)
- **The resolved text's length picks the rendering** (`charCount` = the final text's UTF-16
  code-unit length, after the fallback above):
  - **Any length other than 1 - scroll.** Clears the display, then scrolls the text across it,
    right to left; the text scrolls in from a blank display so any prior content (an earlier draw)
    does not linger under the animation. The scroll ends blank - the trailing blank cycle carries
    the last character off the display.
  - **Length 1 - static show.** Clears the display, shows the character's glyph without scrolling
    (the same glyph a CODAL `print(char)` renders), holds it for the full duration the completion
    formula gives one character, then blanks the display at completion - the end state a scroll of
    the same character would leave. The static show is the scroll-text port method's rendering of a
    one-character request, not a separate port method or trace line.
- The rule awaits the animation (either rendering) and parks until it completes (it does not
  re-fire while parked), except a press or gesture rule that nothing waits for (see Arbitration). On
  completion the handle resolves and the rule resumes on the following `think()`.
- Holds a display lease for the duration; a concurrent draw is arbitrated per the
  lease policy. The optional **`immediately`** modifier preempts the current lease so the show
  starts at once; the optional **`in background`** modifier returns immediately without awaiting the
  show (the lease still runs to completion) - both are described in the lease section.
- Completion (both renderings): `start + (displayWidth + spacing) * (charCount + 1) * delay` ms
  against VM tick time, where `displayWidth` is the target's, `spacing` is 1, `charCount` is the
  text's UTF-16 code-unit length, and the `+ 1` is the trailing blank cycle that clears the last
  character. For the static show the same formula times the hold: a one-character text holds its
  glyph for `(displayWidth + spacing) * 2 * delay` ms and then blanks. The clock is VM logical
  tick time, never wall-clock or animation-frame time.
- Device and trace: the actuator calls a display scroll-text port method with the resolved text;
  the port picks the rendering by length. The wodal sim and the device port both run the
  CODAL-matching animation (or the static show), driven from logical time. The trace emits
  `port display scroll "<bytes>"` when the request crosses the display port - the same line for
  both renderings, since the rendering happens behind the port - plus the async
  `action <id> site <callSiteId> args <argc> <value>... async` dispatch line (the trailing
  `async` marks a handle return rather than a value).

## Member: draw image

- An async actuator placed in `do`. Renders one or more `Image`s to the display.
- **Multiple anonymous `Image` arguments.** The `Image` slot is a **`repeated`** slot (zero or more
  anonymous `Image`s, gathered into a `List<Image>`); with more than one, `draw image` displays each
  in sequence, **holding each for the `duration`** before advancing (one lease spanning the whole
  sequence; total = imageCount x `duration`; the last frame persists after completion). A single
  `Image` is the one-element case (identical to a lone draw); zero is the default-image case.
- Arguments: zero or more anonymous **`Image`s** to draw (each from a `create an image` factory tile,
  a built-in image tile, or an `Image` variable), plus an optional, **named** **duration** Number in
  **seconds** (the `Image`s are the bare anonymous repeated slot, like `display text`'s text; the duration is
  a named slot). The actuator converts the seconds duration to the lease's milliseconds (truncated).
  - **Image default:** when **no** `Image` is supplied, a **target default image** is drawn. On
    micro:bit-v2 that is a smiley face (the target's built-in default image).
  - **Duration default:** when the duration slot is absent or nil, each image holds for **1 second**.
  - **duration 0 with multiple images:** a zero duration is fire-and-forget (no hold), so the
    sequence cannot animate - only the **last** image is painted, fire-and-forget (no lease).
  - The optional **`immediately`** modifier preempts the current display lease so the draw (or the
    whole sequence) runs at once; the optional **`in background`** modifier returns immediately
    without awaiting the draw (the lease still holds for the full duration) - both in the lease section.
- At dispatch the image is pasted onto the display **top-left aligned** (the image's `(0,0)` at
  the display's `(0,0)`) and **clipped to the display dimensions**. An image larger than the
  display is **not** an error - off-screen pixels are clipped. (The fixed `(0,0)` offset is the
  first cut; panning an oversize image is a future image-scroll / animate concern.) What follows
  depends on the duration:
  - **duration 0 - fire-and-forget.** The paste lands and the action completes immediately; the
    fiber continues without suspending and **no lease is taken**. (Only an explicit `0` is
    fire-and-forget; an omitted duration uses the 1 second default below.)
  - **duration > 0 (including the 1 second default) - lock and sleep.** The draw holds a display
    lease for the duration and the fiber sleeps until it elapses, then continues. The display is
    **not** cleared afterward - the image persists until the next draw.

  Duration is non-negative; there is no negative-duration case.
- Completion: `start + duration * 1000` ms against VM tick time (the duration is in seconds; for an
  explicit duration 0 this is the dispatch instant, so the awaited handle is already resolved and
  the fiber does not park).
- The paste happens at dispatch with **no device-driver hold timer**; the lease and completion
  are the VM's. Forwarding a driver-side `delay` on top of the VM lease would double-gate on two
  clocks and could silently drop a write the VM allowed.
- **Transparency: deferred, design open.** The paste always **overwrites** (every image pixel
  written; transparent `.` pixels paint as brightness 0). A future overlay/transparent mode that
  skips transparent pixels is a deferred, undecided design - see Image literals and transparency.

## The `Image` type

- An `Image` is a **registered Struct type** - `{ width, height, pixels }` - not a new VM
  primitive. It reuses the existing struct and literal machinery (both VMs already implement
  structs), so the runtime needs nothing new. The struct stores **opaque integer pixel values**
  plus the dimensions; pixel interpretation is the target's (Target parameterization).
- `pixels` is a **`Buffer`** (the core raw-byte value type): one byte per pixel, row-major,
  values 0-255 (the `codal::ImageData` layout, minus its ref-count header). The values are
  target-interpreted (grayscale on micro:bit). This matches how both CODAL and MakeCode store
  images - a byte buffer, not a list of values.
- **Any dimensions.** The `Image` size is not constrained to the display; `draw image` clips an
  oversize image to the display (above). A target's built-in images are typically display-sized,
  but the type permits any width and height.
- **Instances are literals.** An `Image` value is created by the `create an image` image factory
  (the Tiles), whose image editor (the Simulator) builds the struct; the literal is baked into
  the brain program as a constant and passed to `draw image`. This mirrors the existing `Vector2`
  pattern - a registered struct type plus a custom literal editor (a `CustomLiteralType` whose
  `renderInputFields` is the editor), registered against the core factory API
  (`BrainTileFactoryDef` / `api.defineType` / `registerLiteralFactoryTileDef`).
- The struct *shape* is target-agnostic, so the type is registered in a **shared tier** installed by
  every target (a shared type-atom range above the core and per-target ranges), not on any one
  target. Pixel *interpretation* stays target-owned (it lives in the display port, not the type).
  This lets a second display target reuse the same `Image` type rather than redefine it.

## Image literals and transparency (under consideration)

A readable text literal for authoring an `Image` in TS user code (the Device API), the inline
counterpart to the Simulator image editor, modeled on MakeCode's `img` literal. This is a
working sketch, not settled.

```
const arrow = image(`
. . f . .
. f f f .
f . f . f
. . f . .
. . f . .
`)
```

`.` is an unset pixel (today mapped to brightness 0; a distinct transparency is deferred and open -
see below); a hex digit `0`-`f` is a brightness level. Reflections:

- **The encoding is target-owned, like pixel interpretation - this answers the palette-scaling
  worry.** The literal maps characters to the target's opaque pixel integers; the hex-brightness
  mapping is micro:bit's. A target with a larger palette (>16) defines its own encoding (more
  characters per pixel, or a different scheme) on the same seam that owns pixel interpretation.
  One text encoding never has to scale to every target - the 16-value hex form is simply
  micro:bit's, and a future target brings its own.

- **16 levels is the coarse path; the editor is the fine path.** A hex digit gives 16 brightness
  steps, mapped to the type's full 0-255 (`n * 17`, so `f` -> 255). The image editor authors
  arbitrary 0-255 values; both produce the same `Image` struct.

- **Transparency is an open, deferred design question (NOT decided, NOT scheduled).** A way to mark
  a pixel as transparent (unset) distinct from brightness 0, plus a draw-time **overlay mode** that
  composites over existing content instead of overwriting. It is **not important for micro:bit**, and
  the obvious sketches raise concerns, so the design is intentionally left open. Today `image()` maps
  `.` to brightness 0 (no transparent/explicit-0 distinction) and `draw image` always overwrites.
  Considerations carried forward for the eventual dialog (none is a commitment):
  - *Representation.* Keeping `.` and `0` distinct needs the `Image` value to record transparency
    somewhere. Pixels are full 0-255 bytes, so a byte value cannot mean "transparent" without
    stealing a brightness level; candidates include a separate per-pixel mask (a parallel buffer or
    bitmask - a structural change to the shared `Image` struct) or some other encoding, each with
    tradeoffs still to weigh.
  - *Mode.* An overlay/transparent draw mode (a modifier + a Device-API flag) would skip
    transparent pixels. Note CODAL `paste`'s `alpha` keys transparency on source value 0, which does
    not match a separate-mask representation - a tension any mask-based design has to resolve.
  - *Sequencing.* Representation and mode are coupled (the mode consumes the representation), so the
    representation has no value on its own.
  - *No pressure to decide now.* Image literals recompile from source text every build, so adding
    transparency later costs no migration.

- **Syntax - settled: `image(` backtick `)`, a function over a multiline backtick string** (the form
  above). It is an ordinary exported function in the target's TS stdlib that parses the art and
  returns an `Image` struct - so authoring is plain, inspectable, forkable TS, and end users
  copy-paste the same `image(...)` call to define their own icons. The MakeCode-style tagged template
  (`img` backtick) was considered and **rejected**: tagged templates have no compiler lowering and
  would need a tag-name resolution registry, a large net-new compiler change, whereas a call over a
  template string needs no compiler change (template strings are already supported). Either form
  would build an ordinary `Image` struct - no new VM machinery - but the function form costs nothing
  in the compiler.

- **Format (sketch):** spaces/tabs are insignificant separators (for visual alignment), newlines
  delimit rows, every other character is a pixel; leading/trailing blank lines ignored. Ragged
  rows either error or pad with transparent (a friendliness call). The built-in image set can be
  defined with this same form internally.

## Image editing in VS Code for Web (CodeLens)

TS user code is authored in **VS Code for Web** via the existing Wendoo extension
(`external/wendoo-lang/apps/vscode-extension`, a browser web extension). An image literal in a
TS file gets an in-editor pixel editor through a **CodeLens** - the always-visible affordance the
construct deserves, since VS Code does not expose a clickable gutter widget to extensions.

- **CodeLens.** A provider places an "edit image" lens on each image literal, following the
  extension's existing CodeLens pattern (its `wendoo.json` lock/unlock provider is the model:
  register a provider, bind the lens to a command, re-render via `onDidChangeCodeLenses`).
  Clicking the lens opens the editor.
- **The editor is a webview** (the extension's first), so it must be **browser-only** - Canvas /
  DOM, no Node APIs - and communicate with the extension host by message passing
  (`postMessage` / `onDidReceiveMessage`). It seeds from the literal's current image and posts
  back the edited image.
- **The literal text is the source of truth** - there is no separate asset file. Saving
  round-trips the literal: the literal's backtick-string range is replaced in the document (a
  `WorkspaceEdit` on the open document, or the extension's bridge full-file write through the
  `wendoo://` filesystem). This authors the same `Image` value as the image editor.
- **Literal locations come from the compiler, not regex.** The bridge compiler has the AST and
  reports the source ranges of editable asset literals; the extension places the lenses from
  those. This is a **general asset-literal-location facility**, not image-specific: each location
  is tagged by asset **kind** (image now, the planned sound-effect editor next), so one CodeLens
  mechanism plus a per-kind editor registry serves every asset type - adding a kind is additive,
  no new message per type.
- **How an editable literal is identified, with a target-unaware compiler.** The compiler must not
  know the name `image`, and the extension must not know about targets. The association runs through
  a **kind string** across three independent parties:
  1. The **target stdlib** marks its asset-producing function (e.g. `image`) as an *asset producer
     of a given kind* (`"image"`) - a generic marker the compiler recognizes on **any** declaration,
     authored in the target-contributed stdlib source (so it stays target-owned). The marker names a
     kind, never an editor.
  2. The **compiler** (generic) resolves each call to its declaration; if the declaration carries
     the marker, it emits a `compile:assets` entry `{ range-of-the-string-literal-arg, kind,
     version }`. It only knows "a call to a marked function with a string-literal arg is an editable
     asset of the marker's kind."
  3. The **extension** (generic) maps kind -> editor via the per-kind registry; the lens opens that
     editor seeded from the literal text, and write-back replaces the same range.

  Resolving a call to its declaration requires the stdlib function to be **real compiled source in
  the program** (which the injected-stdlib facility provides) - a hardcoded compiler builtin could
  not carry a target-owned marker without the compiler hardcoding target knowledge. The marker
  *syntax* (a declaration annotation such as a JSDoc `@asset <kind>` tag, vs a branded parameter
  type) is an open editor-phase decision, co-designed with the sound-effect editor. The stdlib's
  `image` function is the carrier; keeping it a single exported function over a plain string literal
  (not a builtin, not interpolated) keeps the mechanism available.
- **Transport: a sibling `compile:assets` message.** The compiler already pushes a per-file
  result after each debounced compile - `CompileDiagnosticsMessage` (`compile:diagnostics`),
  keyed by `file` + content `version` with ranged entries. Asset locations travel in a **sibling
  `compile:assets` message** in the same family, **`version`-keyed** so a lens range matches the
  content it was computed against (no stale lenses after an edit). It is **kind-generic** (each
  entry tagged by asset kind), which keeps diagnostics clean and lets the sound-effect editor
  reuse it. The facility is cross-asset and broader than display; this spec consumes it for
  images.
- This tooling lives in the `wendoo-lang` extension (the reference checkout), distinct from the
  wodal / cpp / microbit-sim display work; it is editor-only and off the parity path.

## micro:bit-v2 target

The concrete fill-in of the target-parameterized pieces for micro:bit-v2:

- **Display dimensions:** 5x5.
- **Pixel interpretation:** grayscale brightness, 0-255 per pixel. A value crossing the display
  port narrows as: coordinates truncate to int16, brightness truncates to uint8 (wrap, no clamp);
  pinned in `docs/specs/contracts/observable-trace.md`.
- **`Image` type:** the `{ width, height, pixels }` struct registered in the **shared type-atom
  tier** (installed by every target, not micro:bit-specific - the shape is target-agnostic; type-atom
  `2048`, the base of the shared range). On micro:bit its pixels are interpreted as grayscale (the
  display port owns that). Images are commonly 5x5 (the display size) but may be any size (clipped on
  draw). The `create an image` image factory (the Tiles) plus the image editor (Simulator, a
  `CustomLiteralType` in the microbit-sim brain editor) author them.
- **Built-in images:** a small append-only library of built-in image/icon literals defined at the
  micro:bit target level - each a predefined `Image` value. The starter set is `heart`, `happy`,
  `sad`, and the four cardinal `arrow` icons (lit pixel 255); `happy` is the default-image smiley.
  The **Tiles** expose them as `Image` literal tiles (built). The **Device API** surfaces them from the
  target-injected TS stdlib (the same stdlib that hosts the `image(...)` builder), imported as
  `import { image, heart } from "stdlib/image"`. The icons are **nullary lazy functions** -
  `export function heart(): Image` returning `image(\`...\`)` - not eager `const`s, so importing the
  library costs nothing at module-init and an unused icon builds nothing (each `image(...)` build is
  ~2,300 VM instructions; an eager 7-icon module would build all of them on import). They are
  target-specific - another target defines its own set, since pixel interpretation differs.
- **Device `Image` analog:** CODAL `codal::Image` - greyscale 8-bit, ref-counted, mutable,
  arbitrary dimensions, constructible from a string / buffer, with paste / crop / shift / clone.
  CODAL ships **no** built-in image library, so the built-in set above is ours to define.
- **display text:** tile key `microbit-v2.display-scroll` (the persisted tile identity, which does
  not track the label), label "display text", action id 1026, function id 1035
  (`ActuatorDisplayScroll`); optional anonymous String default `"hello"`, default per-step delay
  120 ms. With `displayWidth` = 5 and spacing 1, completion is `start + 6 * (charCount + 1) *
  delay`; a one-character text takes the static show and holds its glyph for `6 * 2 * delay` ms
  (1440 ms at the default delay) before blanking. Goldens `display-scroll.mcprogram.bin` +
  `display-scroll.ticks.trace`; the C++ parity test loads the same binary and byte-compares the
  trace.
- **draw image:** tile `draw image` (key `microbit-v2.draw-image`, action id 1031, function id
  1048 `ActuatorDrawImage`; Device-API host-fn `drawImage` id 1049; `Image` shared type-atom id 2048).
  A **`repeated` anonymous** `Image` slot (zero or more, gathered into a `List<Image>`; default a 5x5
  smiley when none) + an optional **named** `duration` in seconds (default 1 second, **per image**);
  the `immediately` modifier (`microbit-v2.immediately`) preempts the lease and the `in background`
  modifier (`microbit-v2.in-background`) returns without awaiting it. Both modifiers apply to
  `display text` and `draw image`, and compose. On device the paste maps
  to a full-frame buffer write (CODAL `printAsync(Image, delay = 0)` semantics, or a direct buffer
  write) with no CODAL hold timer; an oversize image clips via CODAL's paste; a multi-image sequence
  swaps frames per `duration` from the per-`think()` poll. Goldens `draw-image-forget` /
  `draw-image-timed` / `draw-image-dropped` / `draw-image-defaults` / `draw-image-preempt` /
  `draw-image-builtins` (single-image, slot now a `List`) and `draw-image-sequence` /
  `draw-image-sequence-dropped` / `draw-image-sequence-preempt` / `draw-image-sequence-compiled`
  (`.mcprogram.bin` + `.ticks.trace`); the C++ parity test loads the same binaries and byte-compares.

## CODAL display capability coverage

Per the full-surface-design principle, the whole CODAL `MicroBitDisplay` capability set is accounted
for; what is built is a subset, and every gap is marked composable / designed-out / deferred (never
silently omitted).

- **Shipped:** per-pixel `setPixelValue`/`getPixelValue`/`clear` (the Device API); static image paste =
  `print(Image)` -> `draw image` (tile + Device-API `drawImage`, incl. the multi-image
  sequence); `scroll(string)` -> the `display text` tile; static `print(char)` -> the `display
  text` tile's one-character static show.
- **Composable / designed out:** `screenShot()` (capture the display as an `Image`) - composable from
  `getPixelValue`; **display mode** `setDisplayMode`/`getDisplayMode` (greyscale vs binary) - we
  **always run greyscale** (`drawImage` is 0-255), so the binary mode is designed out (no consumer).
- **Designed but not built (genuine capabilities):**
  - **Brightness** - `setBrightness`/`getBrightness` (a global master dim on top of per-pixel values).
    A real capability; would be Device-API `display.setBrightness/getBrightness`. No consumer yet.
  - **`enable()`/`disable()`** - powers the LED matrix off, **freeing the matrix's shared edge-connector
    pins (P3/P4/P6/P7/P9/P10) for GPIO use**. A genuine capability with a **cross-feature interaction**:
    to drive a display-shared pin via `ctx.microbit.gpio`, the display must be disabled. (Cutebot's pins
    - P1/P2/P8/P12/P13/P14/P15/P16 - do **not** overlap the matrix, so Cutebot is unaffected.) No
    consumer yet; note for any GPIO use of the shared pins.
  - **Scroll / animate an `Image`** - CODAL `scroll(Image)` / `animate(Image, stride)` pan a wide image
    across the display (distinct from the discrete multi-image sequence). A future draw-family member.
  - **Static `print(string)`** (non-scrolling multi-character text) - a one-character text shows
    statically via `display text` (shipped, above); a static multi-character show is not surfaced.
    Deferred.
  - **Device-API awaited `scroll()`** - `display text` is tile-only today; expose `display.scroll()` on
    the Device API only when a TS-user-code consumer wants it (no consumer today; also in the Device-API row).
- **Separate roadmap (not a display-output capability):** **light-level sensing** (the LED matrix
  doubles as a light sensor) is a *sensor*, roadmapped under `docs/specs/microbit-context.md`
  ("display light level"), not part of the draw family.

## Conformance

- The wodal microbit module is the oracle; the C++ port mirrors it. Temporal draws are
  byte-matched via the observable trace: a display-port line **per frame shown** (one for a single
  draw, one per swap for a sequence, under the target's narrowing) plus the async `action ... async`
  dispatch line (whose `draw image` `Image` argument renders as a `list <count> <value>...` token,
  the repeated slot's `List<Image>`). Completion resolves on VM tick time, so the trace is
  deterministic and reproducible across both VMs. Goldens live beside the wodal trace specs and the
  C++ parity test loads the same binary.
- The arbitration outcome is part of the trace and is deterministic via round order plus VM-tick
  lease timing: a dropped draw emits its async action line but no display-port line (its paste is
  discarded) and resolves immediately.
- The compiled `Image` value is a brain-program constant and is on the parity path (the `draw
  image` actuator reads the struct and writes the display port identically on both VMs). The
  Simulator editor UI that authors it is sim-only and not byte-matched.
- The device-driver animation-complete event is not on the parity path.

## Open questions

1. ~~**TS-ambient form of the built-in images**~~ **Resolved:** nullary lazy functions (e.g.
   `heart()`) exported from a target-injected TS stdlib (`import { image, heart } from
   "stdlib/image"`), ordinary source compiled with the user's program (functions, not eager `const`s,
   to avoid a module-init build cost). The resulting icon-art duplication (native built-in bytes vs
   the stdlib `image()` calls) is accepted as-is and not tracked; a future asset-library concept
   (images, sound effects packaged separately) would subsume it but is not scheduled.
2. **How far to formalize the target seam now**: the dimensions + interpretation seam is settled,
   and the arcade shield (`docs/specs/arcade-shield.md`) is its second consumer - as a second
   display on the same device rather than a new target. The minimal interface a *new target's*
   display exposes (e.g. width/height accessors, a narrow-pixel hook) remains specified only as
   much as its consumers need.
3. **Transparency - design open.** Not important for micro:bit; intentionally not decided.
   The representation (separate mask vs some other encoding) and the overlay/transparent draw mode
   are an open dialog (see Image literals and transparency); today `.` maps to brightness 0 and draws
   overwrite. (The literal form itself is settled: `image(...)` over a template string.)
4. **VS Code CodeLens editor** (see that section): the concrete shape of the cross-asset
   `compile:assets` facility (the kind tag, the per-entry payload, the editor registry), to be
   co-designed with the planned sound-effect editor; write-back (`WorkspaceEdit` on the open
   document vs the extension's bridge full-file write).
