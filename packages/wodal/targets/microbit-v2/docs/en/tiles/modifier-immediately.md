```brain noframe do
{ "tile": "${tileId}" }
```

# Immediately

Lets a rule that keeps firing cut off the text, image or sound before its own. Without it, only a rule whose condition has just become true does that, and the others wait until the display or the speaker is free.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.button-a"
      ],
      "do": [
        "tile.actuator->microbit-v2.play-sound",
        "tile.literal->struct:<SoundEmoji>->soaring"
      ],
      "children": [],
      "comment": "When button A is pressed, plays soaring, a long sound."
    },
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.temperature",
        "tile.op->gt",
        "tile.literal->number:<number>->30"
      ],
      "do": [
        "tile.actuator->microbit-v2.play-tone",
        "tile.modifier->microbit-v2.immediately"
      ],
      "children": [],
      "comment": "While it is warmer than 30 degrees, keeps beeping, even when button A is pressed."
    }
  ],
  "catalog": [
    {
      "version": 2,
      "kind": "literal",
      "tileId": "tile.literal->number:<number>->30",
      "valueType": "number:<number>",
      "value": 30,
      "valueLabel": "30",
      "displayFormat": "default"
    }
  ]
}
```

## See Also

`tile:tile.modifier->microbit-v2.in-background`
`tile:tile.actuator->microbit-v2.display-scroll`
`tile:tile.actuator->microbit-v2.draw-image`
`tile:tile.actuator->microbit-v2.play-sound`
