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
2. **Run it.** Press button A, then button B, on the simulated micro:bit.
3. **Change it.** Select **Edit** beside the brain. Select a **+** in a rule and choose a tile from the dial at the bottom. The simulator runs the new version when you select **OK**.
4. **Add another brain.** Select **Add brain** and name it. Choose it in the list on a simulated micro:bit to run it there.

## On a Real micro:bit

Select **Connect micro:bit**, then **Flash** beside your brain. If your browser cannot connect, open the brain's **...** menu and choose **Export** to download a `.hex` file, then copy it to the micro:bit's drive.

## See Also

`concept:rule-evaluation`
`concept:vscode`
