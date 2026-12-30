```brain noframe when
{ "tile": "${tileId}" }
```

# Click

Makes a button tile return true when the button comes up after a press shorter than one second.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.button-a",
        "tile.modifier->microbit-v2.click"
      ],
      "do": [
        "tile.actuator->microbit-v2.draw-image",
        "tile.literal->struct:<Image>->happy"
      ],
      "children": [],
      "comment": "When button A is clicked, draws a happy face."
    }
  ],
  "catalog": []
}
```

Use it together with `tile:tile.modifier->microbit-v2.long-click` to give one button two jobs.

## See Also

`tile:tile.modifier->microbit-v2.long-click`
`tile:tile.modifier->microbit-v2.double-click`
`tile:tile.modifier->microbit-v2.pressed`
