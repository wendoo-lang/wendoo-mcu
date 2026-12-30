```brain noframe do
{ "tile": "${tileId}" }
```

# Mysterious

A long, eerie built-in sound, about 4 seconds long.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.light-level",
        "tile.op->lt",
        "tile.literal->number:<number>->20",
        "tile.shaper->once"
      ],
      "do": [
        "tile.actuator->microbit-v2.play-sound",
        "tile.literal->struct:<SoundEmoji>->mysterious"
      ],
      "children": [],
      "comment": "When it gets dark, plays mysterious."
    }
  ],
  "catalog": [
    {
      "version": 2,
      "kind": "literal",
      "tileId": "tile.literal->number:<number>->20",
      "valueType": "number:<number>",
      "value": 20,
      "valueLabel": "20",
      "displayFormat": "default"
    }
  ]
}
```

## See Also

`tile:tile.actuator->microbit-v2.play-sound`
`tile:tile.literal->struct:<SoundEmoji>->soaring`
