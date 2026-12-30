```brain noframe do
{ "tile": "${tileId}" }
```

# Happy

A built-in image of a happy face. `tile:tile.actuator->microbit-v2.draw-image` shows it when you do not choose an image.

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
        "tile.literal->struct:<Image>->happy"
      ],
      "children": [],
      "comment": "When button A is pressed, draws a happy face."
    }
  ],
  "catalog": []
}
```

## See Also

`tile:tile.actuator->microbit-v2.draw-image`
`tile:tile.literal->struct:<Image>->sad`
`tile:tile.lit.factory->image`
