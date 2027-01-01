# micro:bit project screen

The project screen is what `apps/microbit-sim` shows while a project is open. On it a person builds
the brains of the project, tries them on simulated micro:bits, and flashes them to real ones.

It has two views. THE VIEW OF ONE shows one micro:bit beside its brain, which is always open for
editing, with the assistant at hand. THE VIEW OF ALL shows every micro:bit of the project in the
frame of its brain. In both, all micro:bits of the project run, and those in sight can be pressed,
tilted and set.

Terms:

- LABEL: what a micro:bit is called on the screen. It is made from the name of its brain.
- CONTROL: a part of the drawn board that sets what a sensor reads.
- STOPPED: said of a brain that could not be built or loaded, or that failed as it ran.
- DIAL: the tile picker of the brain editor.
- FOLDER HOST MODE: the app inside VS Code, over the project of a workspace folder.

`docs/specs/microbit-home-screen.md` has what comes before: opening, changing and leaving projects,
the board drawing and its buttons, and the cards. In `external/wendoo-lang/docs/specs`,
`live-brain-editor.md` has the shared brain editor and `assistant.md` the assistant. This spec says
what the project screen makes of them.

## Brains and their micro:bits

A brain holds its micro:bits. There is no other grouping, and a micro:bit never changes its brain.

- Every brain has at least one micro:bit, and every micro:bit has a brain. The only micro:bit of a
  brain cannot be deleted.
- THE BRAIN LIST is the app data `brain-list`: the brains in order, each with its micro:bits, and of
  each micro:bit its id and color. The same shape stands in an export and in the `wendoo.json` of a
  folder. Nothing else about a micro:bit is stored: not what its sensors read, its variables, nor the
  page it is on.
- LOADING COMPLETES THE LIST. A brain without micro:bits, or missing from the list, gets one. An entry
  for a brain that does not exist is dropped. What this changed is stored.
- A STORED RECORD THAT COULD NOT BE READ is never written over. The view of all then says so in place
  of the brains, and nothing can be added.
- NAMES. Only brains have names. They need not be unique and nothing enforces it, so a name never
  identifies a brain. A new brain gets a friendly word that no brain of the project has.
- LABELS are made and never stored. The only micro:bit of a brain has the brain's name. Of several,
  each has the name and its number, "Buzzer 2", with a "#" where the name ends in a digit, "Player 1
  #2". The numbers close up after a deletion. Where a label is too long the name is cut short, never
  the number.
- COLORS. A micro:bit keeps its color. An added one gets the color its project has least of. One
  without a stored color, as in a shipped project, gets the color of its place, by the rule of the
  home screen's cards.

ADD BRAIN asks nothing. It makes an empty brain with one micro:bit and opens it. An imported brain gets
a micro:bit of its own too, and is opened. DELETING A BRAIN asks first, and deletes its micro:bits. The
last brain can be deleted: the project then has the view of all, with a sentence and Add brain.

## Running

Time runs from when the project's brains and micro:bits are restored until it closes, in both views.
A change of view, of the micro:bit shown or of the window's layout restarts nothing. Radio reaches all
micro:bits of the project, whichever are in sight.

- LIVE EDITS. There is no OK. An edit goes live 700 ms after the last one, and reaches every micro:bit
  of the brain. A micro:bit restarts only where the built program differs from the one it runs.
- NO EDIT WAITS PAST A HAND-OVER. What waits goes live before the editor turns to another brain or the
  view changes, before a flash, an export, a save and a close, and as the page is hidden.
- RESET starts one micro:bit anew, with the brain as it last went live.
- A CHANGE OF TYPESCRIPT CODE reaches the brains that use it, by the same rule. While the code does not
  compile, a running brain goes on with the last code that did. After a reload there is no such code,
  and the brain is stopped.
- Shared by the micro:bits of a brain: the brain, its undo history, the assistant's conversation. Each
  its own: color, variables, page, what its sensors read.
- Sound begins with the first press or key on the page, as browsers ask.

## The view of one

It is about one brain. Other brains, and adding one, are in the view of all alone.

- THE HEADING is the label of the micro:bit shown, and always a menu, with one micro:bit too: the
  micro:bits of the brain, the one shown marked, then Add a micro:bit and Delete this micro:bit. Adding
  one shows it. Another micro:bit of the brain leaves the editor, its history and the conversation as
  they are.
- BESIDE IT stand Flash, the button to the view of all, and "...", which holds Reset alone. What is
  about the brain belongs in the brain's own menu.
- THE BRAIN EDITOR never closes. The brain's name stands in its header and is renamed there. In a
  narrow editor the name is in the brain's menu alone. That menu has Export .hex and Export
  .mcprogram at its end, and saves a `.brain` file. The editor opens at 90% zoom, and at 100% where the
  pointer is a finger. The zoom is one for all brains while the app runs.

### The assistant

The assistant works on the brain that is open. In the wide layout it stands under the board in one of
three sizes:

| Size | What stands in the column |
| --- | --- |
| folded | the whole board, and the request box alone |
| open | the whole board, and the conversation between it and the box |
| full | a small live board with A and B beside it, and the conversation in the rest |

- ONE ARROW steps from folded to open, to full, and to folded. It sends nothing. The box does not move.
- Sending opens a folded assistant. A press on the small board brings the whole one back.
- It starts folded. The size is one for all brains and projects while the app runs, and is not stored.
- Folding ends nothing. A dot says that the assistant works, or has answered and nobody has seen it.
- With no provider in use it stays folded, with one button that sets one up in place of the box, and
  no arrow.
- An upright window has two sizes, folded and open. A phone has one, open.
- GOING TO THE VIEW OF ALL stops a running turn. What it did stays.

## The view of all

Its heading is for screen readers alone.

Each brain is a frame with its name, Flash, Edit, a "..." menu, its micro:bits, and a button that adds
one. The brains stand in the order of the project.

- All boards have one width: the largest with which every frame fits, from 190 to 420 px, and from 180
  in an upright window. Where the smallest does not fit, the page scrolls.
- A frame says less as it gets narrower. From 440 px on Flash and Edit have words. Below that they are
  icons, and below 315 px Flash is the first entry of the frame's menu.
- THE FRAME'S MENU: Rename, Export .hex, Export .mcprogram, Export .brain, Delete.
- A MICRO:BIT'S MENU: Reset, and Delete this micro:bit.
- THE LABEL of a micro:bit opens it in the view of one. The only micro:bit of a brain shows no label,
  since the frame says the name.
- EDIT opens the brain at the page of its first problem: the first that stops it where it is stopped.
  Without a problem on a page the brain opens where it was left.

A project opens in the view it was left in, on the micro:bit shown last, in this browser. One never
opened before opens in the view of all. Where the micro:bit shown is deleted, another of its brain
takes its place, or else the first of the project.

## Controls on the board

A board has a control for each sensor that ANY page of its brain uses, and nothing in place of the
others. It is the same in both views. The small board has none.

| Sensor | Control |
| --- | --- |
| motion | a joystick at the top right, its list, and dragging the board itself |
| light level, 0 to 255 | a scale left of the display, with a sun under it |
| temperature, -10 to 50 degrees | a thermometer right of the display |

- WHICH ONES comes from the brain's tiles, by the capability bits of the micro:bit target. A TypeScript
  tile has the bits of the sensors its code can reach, which the compiler finds. The app must not scan
  brains or code for sensors itself.
- A brain with any problem can gain a control but loses none, so that nothing goes while a person is in
  the middle of an edit. Without a problem they are exact.
- LIGHT AND TEMPERATURE are those of the room: they stay through an edit and a restart. The board is
  drawn darker or brighter with the light. The lit LEDs are not.
- MOTION. A drag tilts by the angle the sensor reads, and springs back. Quickly to and fro is a shake.
  The joystick leans with it; dragged itself, it tilts while the board stands still to be read. A press
  on it opens the list of gestures, where a posture stays until another is chosen or a hand takes hold.
  As the control goes, the micro:bit is level. `docs/specs/accelerometer.md`, "Simulator", has the
  readings.
- A FINGER ON THE BOARD tilts it in the view of one, and scrolls the page in the view of all. The
  joystick tilts in both.
- THE LABEL AT THE BOARD'S TOP EDGE names the gesture that is recognized while a hand holds the board,
  and for a moment a gesture or a value just set.
- Sound waves lie over whatever is beside a board. They move nothing and take no press.

`packages/wodal` owns what a micro:bit senses and how a gesture feeds the sensor. The app owns what is
drawn and pressed.

## Problems

NOTHING IN THE EDITOR MOVES because a message comes or goes. No message stands among the rules, and
none opens anything by itself.

- A TILE WITH A PROBLEM has a badge: red for one that stops the brain, yellow for a warning. A press on
  it says what is wrong in a pop-up. The words are the shared editor's. The badge of a tile whose code
  has an error is always red, though the brain may still run its last good code.
- A STOPPED BRAIN fades its boards to about a third of their color, with the display dark, so that each
  can still be told by its color. A screen reader hears "stopped". Its Flash is dimmed, and a press on
  it says why in a toast. A brain is stopped too where a page has more rules than a micro:bit can run,
  or where it fails as it runs. The other brains run on, and the next edit that can run starts it again.
- IN THE VIEW OF ALL Edit has a mark: red for a stopped brain, yellow for one that runs with a problem.
  The marks have no number, and the accessible name of Edit says the same.

### The console

The console is a panel at the foot of the brain editor for what is wrong in code. It shows output word
for word, to be selected and copied.

- IT STANDS ONLY WHERE THE PROJECT HAS TYPESCRIPT, of its own or in a library the person installed. The
  micro:bit target, which every project has, does not count.
- Its bar always has one height, and says how many errors there are. Warnings are listed, not counted.
- It lists what the latest compile found in the whole project, then the runtime faults of the brain
  that is open, under that brain's name.
- It is shut until the person opens it. Open, it takes its height from the empty end of the rules, which
  stand still. It gives way to the dial.
- A press on the badge of a tile whose code has an error opens it.

A RUNTIME FAULT is listed once, however often it repeats and on however many micro:bits, up to 20
different ones for a brain. Faults are dropped once the brain runs another program. Without a console a
fault is shown nowhere, and does not mark Edit.

## Flash

One button takes a brain to a real micro:bit. It stands in both views and always takes the brain with
every edit made so far.

| Where | What it does |
| --- | --- |
| a browser with WebUSB | asks for a micro:bit where none is connected, and flashes it |
| folder host mode | writes the `.hex` file to the MICROBIT drive, through VS Code |
| any other browser | is Download: saves the `.hex` file, and says to copy it to the MICROBIT drive |

- The button tells of the progress and of the success itself, in one width throughout. In a frame too
  narrow for the button a toast does.
- What goes wrong is a toast, with what the person can do where that is known. Choosing no micro:bit is
  no error.
- A brain too big to start on a micro:bit is refused, with Flash anyway in the toast.
- One flash runs at a time. Until it is over Flash is unavailable for every brain.
- The browser asks for a micro:bit only right after a press, so a flash begins in the press itself.

## The header and the project menu

The header has Home, the project's name with a pencil that renames it, Libraries, Docs, and the project
menu. The full logo is on the home screen; here it is a mark on the ground behind the boards.

LIBRARIES is a button in the wide and the upright layout. On a phone, upright or sideways, there is no
room for it, and it is the first entry of the project menu. It is in one of the two places, never both.

The project menu holds what is about the project: Libraries, where it has no button; Import project,
Export project, Import brain; VS Code Bridge, Settings; About and the links to Wendoo's pages. It has
no submenus. An export asks first where the project depends on libraries that are not stable.

THE DOCUMENTATION opens at the right. The page gives up that width, so that it covers no rule. In a
narrow window it covers the whole page.

### The VS Code bridge

The bridge is a dialog from the project menu: its switch with the state, the join code while there is
one, what to do with it in VS Code, and the reason with a way back where the connection ended. The
menu's entry says the state while the bridge is on. The switch does not move as the dialog grows.

- The store connects the bridge. No component does so as it mounts.
- The choice belongs to the project. The bridge connects by itself only for a project that the page
  starts with, as after a reload. In a project opened later it starts switched off.
- Switching it off ends the session and forgets the pairing with VS Code.

### Folder host mode

The screen is the same, in whatever width VS Code gives it, without Home, Import project, Export
project, VS Code Bridge and Settings.

A change that VS Code makes to `wendoo.json` is taken up while the app runs. The content of a changed
brain comes into its editor as one step that Undo takes back, and is not written back. Only new
micro:bits and those of changed brains start anew.

## Layouts

The size of the window decides, by the first row that fits:

| Layout | Window | The view of one |
| --- | --- | --- |
| sideways | from 560 px wide and under 560 px high | as phone, with a rail at the left in place of header and bar |
| wide | from 960 px wide | the micro:bit and the assistant in a column, the brain editor beside it |
| upright | from 640 px wide | the micro:bit beside the assistant, the brain editor under them |
| phone | any other | one of micro:bit, Brain and Assistant, chosen in a bar at the bottom |

The column of the wide layout is narrower where the page has less than 1100 px, which an open
documentation can bring about. An on-screen keyboard never changes the layout.

- THE THREE PARTS STAY MOUNTED through every layout and tab: the editor, the assistant and the board.
  Turning the window loses no text, no turn and no edit. What is out of sight is out of reach of the
  pointer, of Tab and of a screen reader, and a board out of sight lets go of what is held on it.
- THE STRIP on a phone is a small live board with A and B, over Brain and Assistant, and beside them in
  the sideways layout. A press on the board leads to the micro:bit.
- THE DIAL needs room. On a phone the strip and the bar or the rail give way to it, and to an on-screen
  keyboard. In the upright layout the micro:bit and the assistant shrink to the strip while it is open.
- ON A PHONE a dot on Assistant tells of its news. A change it lists leads to Brain, and to the rule.
  From the view of all, Edit opens Brain and a label opens micro:bit.
- THE VIEW OF ALL ON A PHONE has the frames below each other, or two abreast in the sideways layout
  where they fit. A frame's plus stands beside its name. The only micro:bit of a brain has no menu there;
  Reset is under micro:bit. In the sideways layout Add brain is in the header.
- Controls to touch are at least 44 px large, but for those drawn on a very small board.

## Keyboard and screen readers

Everything can be done by key, and every control has a name that says which brain or micro:bit it is
about.

- AS A VIEW COMES its heading takes the keyboard. After Edit and Add brain the rules do, and after a
  label too, except on a phone, which shows the micro:bit without them.
- The keyboard is never dropped. A button that moves or becomes unavailable while it works keeps it. A
  menu and a dialog give it back to their button. After a deletion in the view of all the heading takes
  it.
- A NAME is edited in its place. Enter saves; Escape and leaving the field do not.
- THE JOYSTICK tilts while an arrow key is held. Enter or Space opens its list, which has shake and
  freefall too.
- THE SCALES are sliders. Arrow keys, Page Up, Page Down, Home and End set them.
- Escape does not close the brain editor.
- Announced as they happen: a gesture recognized or chosen, that a brain is being flashed and that it
  was, and that the assistant has answered.

## Invariants

- Every brain has a micro:bit and every micro:bit a brain, through loading, import, deletion and a
  change from outside.
- A name identifies nothing. A label is never stored.
- An edit is live before anything takes the brain elsewhere or lets go of it.
- Letting go of a project writes nothing. A save that fails leaves it open.
- A record that could not be read is never written over.
- All micro:bits run in both views, and no change of what is shown restarts one.
- Nothing in the editor moves because a message comes or goes.
- The store holds the view and the micro:bit shown, runs the simulator and connects the bridge. No
  component does any of these as it mounts.
- Colors come from the theme, except in the drawing of the board.

## Ownership

| Owner | Owns |
| --- | --- |
| `apps/microbit-sim` | Both views, the layouts, the board drawing and its controls, the brain list, labels and colors, flash and export, what the console lists |
| `packages/wodal` | What a simulated micro:bit senses and does, the gestures, radio, and which tiles use which sensor |
| `@wendoo/ui` | The brain editor, live edits, badges with their words, the panel under the rules |
| `@wendoo/assistant-panel` | The assistant's panel, its conversation and the rule of the dot |
| `@wendoo/bridge-app` | The open project's brains and their diagnostics, the VS Code bridge, the folder session |

The packages of the last three rows are shared with ecosim. A change to one is checked in both apps.
