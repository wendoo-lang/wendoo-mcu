```brain noframe when
{ "tile": "${tileId}" }
```

# Tilt Down

Makes `tile:tile.sensor->microbit-v2.gesture` return true while the micro:bit is upside down, with the logo at the bottom.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.gesture",
        "tile.modifier->microbit-v2.tilt-down"
      ],
      "do": [
        "tile.actuator->microbit-v2.draw-image",
        "tile.literal->struct:<Image>->sad"
      ],
      "children": [],
      "comment": "While it is upside down, shows a sad face."
    }
  ],
  "catalog": []
}
```

## See Also

`tile:tile.sensor->microbit-v2.gesture`
`tile:tile.modifier->microbit-v2.tilt-up`
