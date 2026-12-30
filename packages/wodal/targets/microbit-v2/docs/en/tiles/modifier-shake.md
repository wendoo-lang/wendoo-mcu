```brain noframe when
{ "tile": "${tileId}" }
```

# Shake

Makes `tile:tile.sensor->microbit-v2.gesture` return true while the micro:bit is shaken. A gesture tile without a modifier does the same.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.gesture",
        "tile.modifier->microbit-v2.shake",
        "tile.shaper->once"
      ],
      "do": [
        "tile.actuator->microbit-v2.play-sound",
        "tile.literal->struct:<SoundEmoji>->giggle"
      ],
      "children": [],
      "comment": "When the micro:bit is shaken, plays giggle."
    }
  ],
  "catalog": []
}
```

## See Also

`tile:tile.sensor->microbit-v2.gesture`
`tile:tile.modifier->microbit-v2.freefall`
