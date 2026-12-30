```brain noframe do
{ "tile": "${tileId}" }
```

# Arrow North

A built-in image of an arrow that points up.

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
      "comment": "While the micro:bit is standing up, shows an arrow up."
    }
  ],
  "catalog": []
}
```

## See Also

`tile:tile.actuator->microbit-v2.draw-image`
`tile:tile.literal->struct:<Image>->arrow-south`
`tile:tile.lit.factory->image`
