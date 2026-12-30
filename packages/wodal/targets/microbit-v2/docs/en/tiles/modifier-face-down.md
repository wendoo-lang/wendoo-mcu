```brain noframe when
{ "tile": "${tileId}" }
```

# Face Down

Makes `tile:tile.sensor->microbit-v2.gesture` return true while the micro:bit lies flat with its display down.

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

`tile:tile.sensor->microbit-v2.gesture`
`tile:tile.modifier->microbit-v2.face-up`
