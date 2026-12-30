```brain noframe when
{ "tile": "${tileId}" }
```

# Face Up

Makes `tile:tile.sensor->microbit-v2.gesture` return true while the micro:bit lies flat with its display up.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.gesture",
        "tile.modifier->microbit-v2.face-up"
      ],
      "do": [
        "tile.actuator->microbit-v2.draw-image",
        "tile.literal->struct:<Image>->happy"
      ],
      "children": [],
      "comment": "While the display faces up, shows a happy face."
    }
  ],
  "catalog": []
}
```

## See Also

`tile:tile.sensor->microbit-v2.gesture`
`tile:tile.modifier->microbit-v2.face-down`
