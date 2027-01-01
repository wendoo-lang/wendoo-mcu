# Connect VS Code

You can write your own tiles in TypeScript, in **VS Code for the Web** with the **Wendoo** extension. Once it is connected to this app, a sensor, actuator or shaper you write there appears in the brain editor.

## Setup

1. **Install the extension.** Open [vscode.dev](https://vscode.dev), open the **Extensions** view, search for **Wendoo** and install it.
2. **Get a join code.** In this app, open your project, then the **Project menu** (the three lines), and select **VS Code Bridge**. Turn on the switch and copy the join code.
3. **Connect.** In vscode.dev, open the Command Palette (Ctrl+Shift+P, or Cmd+Shift+P on a Mac) and run **Wendoo: Connect**. Paste the join code and press Enter.

The app now shows **connected** beside the switch, and the project's files appear in VS Code. The two connect again by themselves after a reload, while the switch is on.

## Write a Tile

1. In the Command Palette, run **Wendoo: Create New Sensor**, **Create New Actuator** or **Create New Shaper**. A starter file opens.
2. Change it and save. The app builds it, and the tile appears in the brain editor.

If the tile does not appear, look in the **Problems** panel of VS Code, or open the **Console** under the rules in the brain editor.

## Useful Calls

VS Code lists everything your code can use as you type `ctx.microbit.`. These are good ones to start with:

| Call | What it does |
| --- | --- |
| `ctx.microbit.display.scrollText("hi")` | Scrolls text across the display |
| `ctx.microbit.display.setPixelValue(2, 2, 255)` | Lights the LED in the middle |
| `ctx.microbit.audio.playTone(440)` | Plays a beep |
| `ctx.microbit.buttonA.isPressed()` | Returns 1 while button A is down, and 0 otherwise |
| `ctx.microbit.accelerometer.getX()` | Returns how far the board is tilted left or right |

Text, images and sounds take time. To wait until one ends, write `await` before the call, in an `async` function.

## See Also

`concept:about`
