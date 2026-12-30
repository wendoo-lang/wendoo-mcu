```brain noframe do
{ "tile": "${tileId}" }
```

# Duration

Sets how long `tile:tile.actuator->microbit-v2.draw-image` holds each image, or how long `tile:tile.actuator->microbit-v2.play-tone` lasts, in seconds. Optional, defaults to 1 for an image and 0.5 for a beep.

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
        "tile.literal->struct:<Image>->happy",
        "tile.literal->struct:<Image>->heart",
        "tile.parameter->microbit-v2.duration",
        "tile.literal->number:<number>->0.5[time_seconds]"
      ],
      "children": [],
      "comment": "When button A is pressed, shows a happy face and then a heart, half a second each."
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

With a duration of 0, an image is drawn and the rule goes on at once.

## See Also

`tile:tile.actuator->microbit-v2.draw-image`
`tile:tile.actuator->microbit-v2.play-tone`
