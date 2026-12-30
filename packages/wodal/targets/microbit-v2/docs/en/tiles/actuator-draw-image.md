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
| `tile:tile.modifier->microbit-v2.immediately` | Modifier | Cuts off what the display is showing. Optional, defaults to dropping the new image. |
| `tile:tile.modifier->microbit-v2.in-background` | Modifier | Lets the rule go on at once. Optional, defaults to waiting. |

## Good to Know

- The rule waits until every image has been held for its time.
- The display shows one thing at a time. An image drawn while text or another image is showing is dropped, unless it has `tile:tile.modifier->microbit-v2.immediately`.

## See Also

`tile:tile.lit.factory->image`
`tile:tile.actuator->microbit-v2.display-clear`
`concept:sequencing`

```assistant
Several images in one draw play in order, each held for the duration, and the last stays on the display -- one draw is a whole animation. The rule holds until the sequence has finished showing: until then a rule under it does not get its turn, and this rule cannot fire again; when the hold ends the rule may fire again, so one rule drawing the full sequence is how an animation loops. Do not split an animation's frames across rules: a draw asked for while the display is busy is dropped, so racing rules lose frames. Add "in background" to let the rule carry on, or "immediately" to cut off what the display is showing. There is no blank built-in image; for a blank or dim frame, mint one with the create-an-image factory (all-zero digits make a dark screen) or use an image the user has drawn.
```
