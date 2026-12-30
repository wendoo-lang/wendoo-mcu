```brain noframe when
{ "tile": "${tileId}" }
```

# Freefall

Makes `tile:tile.sensor->microbit-v2.gesture` return true while the micro:bit is falling, such as when it is tossed onto a pillow.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.gesture",
        "tile.modifier->microbit-v2.freefall",
        "tile.shaper->once"
      ],
      "do": [
        "tile.actuator->microbit-v2.play-sound",
        "tile.literal->struct:<SoundEmoji>->spring"
      ],
      "children": [],
      "comment": "When the micro:bit falls, plays spring."
    }
  ],
  "catalog": []
}
```

## See Also

`tile:tile.sensor->microbit-v2.gesture`
`tile:tile.modifier->microbit-v2.shake`
