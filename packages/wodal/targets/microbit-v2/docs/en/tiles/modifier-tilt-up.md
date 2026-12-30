```brain noframe when
{ "tile": "${tileId}" }
```

# Tilt Up

Makes `tile:tile.sensor->microbit-v2.gesture` return true while the micro:bit is standing up, with the logo at the top.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.gesture",
        "tile.modifier->microbit-v2.tilt-up"
      ],
      "do": [
        "tile.actuator->microbit-v2.draw-image",
        "tile.literal->struct:<Image>->arrow-north"
      ],
      "children": [],
      "comment": "While it is standing up, shows an arrow up."
    }
  ],
  "catalog": []
}
```

## See Also

`tile:tile.sensor->microbit-v2.gesture`
`tile:tile.modifier->microbit-v2.tilt-down`
