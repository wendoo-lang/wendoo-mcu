# Wendoo micro:bit Simulator

Program a BBC micro:bit in your browser, try the program on a simulated one, then put it on a real board. The program is called a **brain**, and it is a list of rules like this one:

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.button-a",
        "tile.modifier->microbit-v2.pressed"
      ],
      "do": [
        "tile.actuator->microbit-v2.draw-image",
        "tile.literal->struct:<Image>->heart"
      ],
      "children": []
    }
  ],
  "catalog": []
}
```

**WHEN** is the condition, and **DO** is the action. This rule draws a heart when button A is pressed.

## Try It

1. **Start a project.** Select **New project** on the home screen. Its simulated micro:bit already runs a small brain with two rules.
2. **Run it.** Press button A or button B on the simulated micro:bit. One draws a heart, the other a happy face.
3. **Change it.** Select **Edit** (the pencil) beside the brain's name. Select a **+** in a rule and choose a tile from the dial at the bottom. About a second later, the micro:bit runs the changed brain.
4. **Add more.** Select **Show all micro:bits** (the four squares). There, **Add a micro:bit** gives a brain one more micro:bit to run on, and **Add brain** makes a new brain with a micro:bit of its own.

If your brain uses motion, light or temperature, its simulated micro:bit has controls for them on the board.

## On a Real micro:bit

Connect the micro:bit to your computer with a USB cable and select **Flash** (the USB sign) beside your brain's name. The first time, your browser asks you to choose the micro:bit.

If the button is **Download** instead, your browser cannot flash. Select it to download a `.hex` file, then copy the file to the **MICROBIT** drive.

## See Also

`concept:rule-evaluation`
`concept:vscode`
