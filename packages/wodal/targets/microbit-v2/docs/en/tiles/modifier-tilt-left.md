```brain noframe when
{ "tile": "${tileId}" }
```

# Tilt Left

Makes `tile:tile.sensor->microbit-v2.gesture` return true while the micro:bit is tilted far over to the left, more than halfway to standing on its left edge.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.gesture",
        "tile.modifier->microbit-v2.tilt-left"
      ],
      "do": [
        "tile.actuator->microbit-v2.draw-image",
        "tile.literal->struct:<Image>->arrow-west"
      ],
      "children": [],
      "comment": "While it is tilted left, shows an arrow to the left."
    }
  ],
  "catalog": []
}
```

## See Also

`tile:tile.sensor->microbit-v2.gesture`
`tile:tile.modifier->microbit-v2.tilt-right`
