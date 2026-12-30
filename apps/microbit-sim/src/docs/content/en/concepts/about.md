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

1. **Add a brain.** Select **Add brain** and name it. The Brain Editor opens.
2. **Build a rule.** Select a **+** in the rule and choose a tile from the dial at the bottom. Select **OK** to save.
3. **Run it.** Choose your brain in the list on a simulated micro:bit, then press its buttons.
4. **Change it.** Select **Edit** beside the brain. The simulator runs the new version when you select **OK**.

## On a Real micro:bit

Select **Connect micro:bit**, then **Flash** beside your brain. If your browser cannot connect, open the brain's **...** menu and choose **Export** to download a `.hex` file, then copy it to the micro:bit's drive.

## See Also

`concept:rule-evaluation`
`concept:vscode`
