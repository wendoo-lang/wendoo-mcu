```brain noframe do
{ "tile": "${tileId}" }
```

# Arrow East

A built-in image of an arrow that points to the right.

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

`tile:tile.actuator->microbit-v2.draw-image`
`tile:tile.literal->struct:<Image>->arrow-west`
`tile:tile.lit.factory->image`
