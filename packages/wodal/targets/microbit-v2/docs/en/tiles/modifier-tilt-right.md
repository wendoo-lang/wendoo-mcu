```brain noframe when
{ "tile": "${tileId}" }
```

# Tilt Right

Makes `tile:tile.sensor->microbit-v2.gesture` return true while the micro:bit is tilted far over to the right, more than halfway to standing on its right edge.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.gesture",
        "tile.modifier->microbit-v2.tilt-right"
      ],
      "do": [
        "tile.actuator->microbit-v2.draw-image",
        "tile.literal->struct:<Image>->arrow-east"
      ],
      "children": [],
      "comment": "While it is tilted right, shows an arrow to the right."
    }
  ],
  "catalog": []
}
```

## See Also

`tile:tile.sensor->microbit-v2.gesture`
`tile:tile.modifier->microbit-v2.tilt-left`
