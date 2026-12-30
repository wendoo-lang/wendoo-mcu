```brain noframe do
{ "tile": "${tileId}" }
```

# Soaring

A built-in sound that rises for a long time, about 8 seconds.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.gesture",
        "tile.modifier->microbit-v2.tilt-up",
        "tile.shaper->once"
      ],
      "do": [
        "tile.actuator->microbit-v2.play-sound",
        "tile.literal->struct:<SoundEmoji>->soaring"
      ],
      "children": [],
      "comment": "When the micro:bit is stood up, plays soaring."
    }
  ],
  "catalog": []
}
```

## See Also

`tile:tile.actuator->microbit-v2.play-sound`
`tile:tile.literal->struct:<SoundEmoji>->twinkle`
