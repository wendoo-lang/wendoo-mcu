# micro:bit home screen

The home screen is what `apps/microbit-sim` shows while no project is open. It says what the app is,
lets a person try it before making anything, and is the one place where projects are listed, made,
opened, copied, imported and deleted.

From top to bottom it holds a header with the documentation and the settings, THE BAND, the person's
projects, the examples, and a footer of links. The band is the introduction: a live micro:bit, called
THE BENCH, beside the rules it runs.

Terms:

- STARTER: the shipped project that every new project is a copy of.
- EXAMPLE: a shipped project that opens as a copy.
- BRAIN LIST: the brains of a project in order, each with its micro:bits and their colors
  (`docs/specs/microbit-project-screen.md`, "Brains and their micro:bits").
- FOLDER HOST MODE: the app inside VS Code, over the project of a workspace folder.

## When it shows

The store holds one view, `home` or `project`, and the app renders that view alone.

- The view turns to `project` only when the opened project's brain list has been restored and its
  micro:bits stand, so the project screen never shows a half-loaded project. It turns to `home` when
  no project is open. While one project takes the place of another it stays `project`.
- A reload returns to the project the tab had open. A new tab starts at home, and so does a tab whose
  project was deleted, is open in another tab, or cannot be loaded. The app never opens or creates a
  project that nobody asked for.
- The documentation pages under `/docs` have no view and open no project.
- Folder host mode always has the folder's project open. Its view is always `project`, and its
  project screen offers no way home.
- When the view changes, the keyboard focus goes to the heading of the view that arrives.

## Changing projects

These rules hold for leaving, opening, creating, copying and importing alike.

- SAVE FIRST. Leaving a project saves it. If the save fails the project stays open, whole, and the
  person is told.
- ONE CHANGE AT A TIME. While a change is under way, asking for another does nothing. The home screen
  shows that it is busy, and its project actions take no press. Choosing a file to import is not yet
  a change; the change begins once a file is chosen.
- LETTING GO WRITES NOTHING. As a project closes, its brain list and its micro:bits are emptied in
  memory only. Every write of the list goes to the project it belongs to, and to none while it belongs
  to none. An empty list must never replace a stored one. Closing also stops the project's simulator
  and whatever the assistant is doing.
- A project is open in one tab at a time. Opening one that another tab holds fails with a message
  that says so, and the app stays where it was.

CREATING asks nothing. It copies the starter under the first free numbered name and opens the copy;
the person renames it in the project's header. OPENING AN EXAMPLE copies it under the example's own
name, or that name with the first free number from 2. The shipped document is never changed, and two
copies share nothing. An IMPORTED project keeps the name its file gives, even where another project
has it. All three open the new project at once.

DELETING is offered for the person's own projects only, asks first on the card itself, and cannot be
undone. It removes the project, what its card shows, and its UI preferences. A project that is open
in another tab can be deleted; that tab then goes home. The list follows changes made in other tabs.

## The bench

The bench is a real simulated micro:bit, not an animation: a person presses its buttons and the rules
beside it run.

It is a simulator of its own over the app's one Wendoo environment, separate from the simulator that
holds a project's micro:bits. The environment must not be created a second time for it. It stores
nothing, and it never touches a project's micro:bits or records.

### One source

The first page of the starter's brain is the single source of what the bench runs, the rules the band
shows, and what a new project starts with. The bench reads it from the starter's document, and the
band renders the rules from the same stored tiles in the app's real tile components. They cannot
drift apart, and must not be given separate copies.

The band's words are not derived: the sentence that introduces the rules, the prompt under the board,
and the names of the pictures. The arrow is not derived either. A change to the starter's rules must
bring them in step.

### The starter's rules are simple on purpose

The starter has two rules: button A draws one picture, button B another. Each says which button and
which picture, and no more. They carry neither `immediately` nor `in background`. An example teaches
by being simple, and a beginner should not meet a timing modifier in the first rule they read.

This has a visible cost. A picture holds the display for one second, and by `display.md` ("Arbitration") a
draw that arrives during another's hold is dropped. So a press of B soon after A may not show, and
pressing A and B together shows the picture of the first rule alone. This is the behavior of the
language, and the bench shows it as it is. Do not hide it with modifiers in the starter, or with a
bench that behaves unlike a project's simulator.

### Life of the bench

- It starts after the project list has loaded and been painted, so it never delays the list.
- Its time runs only while the board is in view and the page is visible.
- It is disposed with the home screen. Visit after visit, at most one is running.
- If its brain does not build or load, the board becomes a dark picture that takes no presses, the
  line under it is empty, and everything else on the screen works.

A press shorter than a frame still counts: the device sees the input down for at least one frame
before it is let up. A press made while the bench stands still is taken when its time goes on.

### What it shows

- THE ARROW. Until a rule draws, the display shows an arrow toward button A. The app paints it
  straight on the display. It holds nothing, so the first press shows, and no rule claims it.
- THE RING. A rule has a ring around it while the input it reads is down, and for a moment after. The
  ring follows the input, not the VM. It answers the press at once, even where the draw is dropped.
- THE LINE under the board follows the display, not the input. It names the rule whose picture the
  display shows, and before that it says what to press. It is therefore always true, also when a
  press was dropped. It is announced politely to screen readers.

The ring and the line can differ for a moment after a dropped press. That is intended: one says what
was pressed, the other what is shown. The runtime reports no rule events for either.

## The board drawing

`MicrobitBoard` draws a micro:bit v2 at any width. It is presentational: it takes the brightness of
the 25 LEDs, the inputs to draw as down, a color and a label, and knows no store and no simulator.

- INTERACTIVE ONLY WITH A HANDLER. With a handler for presses, A, B, the logo and A+B are real
  buttons with names and focus frames. Without one the board is a picture that takes neither pointer
  nor focus. The cards use the picture.
- CONTROLS for motion, light and temperature stand on it only where they are given. The bench and the
  cards give none. `docs/specs/microbit-project-screen.md` has them.
- THE A+B BUTTON is not on a real micro:bit. It exists because one pointer cannot press two buttons.
  It appears only on a board that takes presses, never on a picture of one, and holds A and B, whose
  caps go down with it.
- HOLDING. An input is down while at least one pointer or key holds a button that includes it. A
  pointer holds from down until up, cancel or leaving the button. Space and Enter hold while down,
  without repeat. Losing focus releases the button, and unmounting the board releases everything.
- A CLICK ALONE, which is all that some assistive technology sends, makes a short timed press. A click
  that ends a pointer's or a key's press adds nothing.
- HIT AREAS are larger than the drawn buttons, at least 44 by 44 CSS pixels on all but very small
  boards. Those of B and A+B meet but never overlap.
- COLORS. A board is blue, yellow, green or red, as the real one is. The bench takes one at
  random each time the screen opens.

Many boards share a page, so every id inside a drawing is unique to its instance.

## Cards

A project's card shows its micro:bits as they were last seen.

- THE RECORD. The app data `card-boards` holds the displays of the first three micro:bits and how many
  there are in all. It is stored as the project is about to be saved for closing, and as the page is
  hidden. The card draws the three and gives the rest as a number.
- It is a convenience, never a source of truth. Failing to store it does not stop the project from
  closing. It is not part of an export, and it is not written in folder host mode.
- WITHOUT A READABLE RECORD the card draws the micro:bits of the stored brain list dark, or one dark
  micro:bit where the list has none. Every project has a card.
- COLOR. The ground follows from the project's id, so a card keeps it through a rename and across
  reloads. Each micro:bit is drawn in its own color, which the project stores. One without a stored
  color, as in a project never opened, takes the color of its place: the first follows from the
  project's id, and those after it take the next colors in turn. An example names its own colors and
  displays.

The person's projects stand with the last used first, after the card that creates one. The examples
keep a fixed order.

THE DELETE BUTTON is brought out by the pointer over the picture where the pointer is fine. Under a
finger, which cannot hover, it is always in sight beside the title, clear of the boards. By keyboard,
Delete or Backspace on a card asks for the deletion. The question starts on its cancel button, and
Escape takes it back.

## Layout

- WIDE. The heading, the text, the rules and the ways on stand beside the board. Where the text column
  is too narrow for a rule on one line, the ways on move above the rules.
- NARROW. One column: heading, board, ways on, text, rules. The board and the button that makes a
  project come before anything to read.
- LOW, such as a phone held sideways. Two columns, with the ways on directly under the heading and the
  board sized by the height of the window, so that the whole board is in sight.
- FIRST VISIT. With no projects, the person's group is left out, and Import stands with the examples.
  The band already offers a new project.
- REDUCED MOTION. Transitions and animations of the page are cut to nothing. The bench still runs and
  answers presses; it changes only when pressed.

Colors come from the theme. No component of the screen writes one, except the drawing of the board,
whose colors are those of the object.

## Ownership

| Owner | Owns |
| --- | --- |
| `apps/microbit-sim` | The view, the band, the bench, the board drawing, the card record, the starter and the examples |
| `packages/wodal` | The behavior of the simulated micro:bit. Nothing in it exists for this screen |
| `@wendoo/app-host` | Projects, their storage, the lock between tabs, naming, reading and importing documents |
| `@wendoo/bridge-app` | The host that loads, saves and unloads the open project |
| `@wendoo/ui` | `ProjectGroups`: the groups, the cards, deletion with its question, and the order of cards |

`ProjectGroups` is shared with ecosim, whose home screen uses the same cards with pictures by URL. It
takes a drawing as a plain React node and knows nothing of micro:bits. A change to it is a change to
both home screens, and is checked in both apps.
