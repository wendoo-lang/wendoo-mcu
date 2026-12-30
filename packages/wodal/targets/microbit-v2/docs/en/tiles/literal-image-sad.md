```brain noframe do
{ "tile": "${tileId}" }
```

# Sad

A built-in image of a sad face.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.button-b"
      ],
      "do": [
        "tile.actuator->microbit-v2.draw-image",
        "tile.literal->struct:<Image>->sad"
      ],
      "children": [],
      "comment": "When button B is pressed, draws a sad face."
    }
  ],
  "catalog": []
}
```

## See Also

`tile:tile.actuator->microbit-v2.draw-image`
`tile:tile.literal->struct:<Image>->happy`
`tile:tile.lit.factory->image`
