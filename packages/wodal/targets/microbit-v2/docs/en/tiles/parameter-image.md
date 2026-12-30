```brain noframe do
{ "tile": "${tileId}" }
```

# Image

The image that `tile:tile.actuator->microbit-v2.draw-image` shows. Place it right after that tile, and add more to play them in order. Optional, defaults to `tile:tile.literal->struct:<Image>->happy`.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.button-a"
      ],
      "do": [
        "tile.actuator->microbit-v2.draw-image",
        "tile.literal->struct:<Image>->heart"
      ],
      "children": [],
      "comment": "When button A is pressed, draws a heart."
    }
  ],
  "catalog": []
}
```

## See Also

`tile:tile.actuator->microbit-v2.draw-image`
`tile:tile.lit.factory->image`
