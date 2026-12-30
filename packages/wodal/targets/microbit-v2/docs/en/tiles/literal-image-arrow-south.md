```brain noframe do
{ "tile": "${tileId}" }
```

# Arrow South

A built-in image of an arrow that points down.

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
        "tile.literal->struct:<Image>->arrow-south"
      ],
      "children": [],
      "comment": "When button B is pressed, shows an arrow down."
    }
  ],
  "catalog": []
}
```

## See Also

`tile:tile.actuator->microbit-v2.draw-image`
`tile:tile.literal->struct:<Image>->arrow-north`
`tile:tile.lit.factory->image`
