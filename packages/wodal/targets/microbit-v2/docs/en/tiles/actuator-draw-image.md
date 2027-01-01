```brain noframe do
{ "tile": "${tileId}" }
```

# Draw Image

Shows an image on the display. Several images in a row play as an animation, and the last one stays.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.button-a"
      ],
      "do": [
        "tile.actuator->microbit-v2.draw-image",
        "tile.literal->struct:<Image>->heart"
      ],
      "children": [],
      "comment": "When button A is pressed, draws a heart."
    }
  ],
  "catalog": []
}
```

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [],
      "do": [
        "tile.actuator->microbit-v2.draw-image",
        "tile.literal->struct:<Image>->happy",
        "tile.literal->struct:<Image>->sad",
        "tile.parameter->microbit-v2.duration",
        "tile.literal->number:<number>->0.5[time_seconds]"
      ],
      "children": [],
      "comment": "Shows a happy and a sad face in turn, half a second each, again and again."
    }
  ],
  "catalog": [
    {
      "version": 2,
      "kind": "literal",
      "tileId": "tile.literal->number:<number>->0.5[time_seconds]",
      "valueType": "number:<number>",
      "value": 0.5,
      "valueLabel": "0.5",
      "displayFormat": "time_seconds"
    }
  ]
}
```

## Parameters

| Parameter | Type | Description |
| --- | --- | --- |
| (anonymous) | `Image` | The image to draw. Add more to play them in order. Optional, defaults to `tile:tile.literal->struct:<Image>->happy`. |
| `tile:tile.parameter->microbit-v2.duration` | `Number` | How long each image is held, in seconds. Optional, defaults to `1`. |
| `tile:tile.modifier->microbit-v2.immediately` | Modifier | Lets a rule that keeps firing cut in too. Optional, defaults to waiting its turn. |
| `tile:tile.modifier->microbit-v2.in-background` | Modifier | Lets the rule go on at once. Optional, defaults to waiting. |

## Good to Know

- The display shows one thing at a time. A rule whose condition becomes true replaces what is showing. A rule that keeps firing waits until the display is free.

## See Also

`tile:tile.lit.factory->image`
`tile:tile.actuator->microbit-v2.display-clear`
`concept:sequencing`

```assistant
Several images in one draw play in order, each held for the duration, and the last stays on the display -- one draw is a whole animation. A rule whose condition has just become true takes the display: its image cuts off what is showing. While the display is busy, the image of a rule whose condition only stays true, an empty WHEN included, is dropped, and so is that of a step that follows one that took time. The rule holds until the sequence has finished showing: until then a rule under it or a THEN after it does not get its turn, and this rule cannot fire again. The exception is a rule with a button or gesture sensor in its own WHEN, or a THEN after such a rule, when it has no child rules and no THEN or ELSE after it: it does not hold, so the next press starts it again. When the hold ends the rule may fire again, so one rule drawing the full sequence is how an animation loops. Do not split an animation's frames across rules that run side by side: they drop or cut off each other's frames. Add "in background" to let any rule carry on, or "immediately" to cut in from a rule that only stays true. There is no blank built-in image; for a blank or dim frame, mint one with the create-an-image factory (all-zero digits make a dark screen) or use an image the user has drawn.
```
