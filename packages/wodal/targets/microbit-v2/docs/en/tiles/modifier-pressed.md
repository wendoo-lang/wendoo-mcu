```brain noframe when
{ "tile": "${tileId}" }
```

# Pressed

Makes a button tile return true on the frame the button goes down. A button tile without a modifier does the same.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.button-a",
        "tile.modifier->microbit-v2.pressed"
      ],
      "do": [
        "tile.actuator->microbit-v2.draw-image",
        "tile.literal->struct:<Image>->heart"
      ],
      "children": [],
      "comment": "When button A goes down, draws a heart."
    }
  ],
  "catalog": []
}
```

## See Also

`tile:tile.sensor->microbit-v2.button-a`
`tile:tile.modifier->microbit-v2.released`
`tile:tile.modifier->microbit-v2.held`
