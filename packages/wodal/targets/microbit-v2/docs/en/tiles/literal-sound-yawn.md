```brain noframe do
{ "tile": "${tileId}" }
```

# Yawn

A slow, sleepy built-in sound, about 3 seconds long.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.gesture",
        "tile.modifier->microbit-v2.face-down",
        "tile.shaper->once"
      ],
      "do": [
        "tile.actuator->microbit-v2.play-sound",
        "tile.literal->struct:<SoundEmoji>->yawn"
      ],
      "children": [],
      "comment": "When the micro:bit is laid on its face, plays yawn."
    }
  ],
  "catalog": []
}
```

## See Also

`tile:tile.actuator->microbit-v2.play-sound`
`tile:tile.literal->struct:<SoundEmoji>->sad`
