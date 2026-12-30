```brain noframe when
{ "tile": "${tileId}" }
```

# Double Click

Makes a button tile return true on the second of two quick presses.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.button-a",
        "tile.modifier->microbit-v2.double-click"
      ],
      "do": [
        "tile.actuator->microbit-v2.draw-image",
        "tile.literal->struct:<Image>->heart"
      ],
      "children": [],
      "comment": "When button A is pressed twice quickly, draws a heart."
    }
  ],
  "catalog": []
}
```

## Good to Know

- The second press has to start within half a second of the first one ending.
- A rule with `tile:tile.modifier->microbit-v2.click` or `tile:tile.modifier->microbit-v2.pressed` on the same button fires too.

## See Also

`tile:tile.modifier->microbit-v2.click`
`tile:tile.modifier->microbit-v2.pressed`
`tile:tile.sensor->microbit-v2.button-a`
