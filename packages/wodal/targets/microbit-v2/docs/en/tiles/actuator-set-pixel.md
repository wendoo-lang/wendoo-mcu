```brain noframe do
{ "tile": "${tileId}" }
```

# Set Pixel

Sets the brightness of one LED of the display. The other LEDs stay as they are.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.button-a"
      ],
      "do": [
        "tile.actuator->microbit-v2.display-set-pixel",
        "tile.parameter->microbit-v2.x",
        "tile.literal->number:<number>->2",
        "tile.parameter->microbit-v2.y",
        "tile.literal->number:<number>->2"
      ],
      "children": [],
      "comment": "When button A is pressed, lights the LED in the middle."
    }
  ],
  "catalog": [
    {
      "version": 2,
      "kind": "literal",
      "tileId": "tile.literal->number:<number>->2",
      "valueType": "number:<number>",
      "value": 2,
      "valueLabel": "2",
      "displayFormat": "default"
    }
  ]
}
```

## Parameters

| Parameter | Type | Description |
| --- | --- | --- |
| `tile:tile.parameter->microbit-v2.x` | `Number` | The column, from 0 at the left to 4 at the right. Optional, defaults to `0`. |
| `tile:tile.parameter->microbit-v2.y` | `Number` | The row, from 0 at the top to 4 at the bottom. Optional, defaults to `0`. |
| `tile:tile.parameter->microbit-v2.brightness` | `Number` | From 0, which is off, to 255. Optional, defaults to `255`. |

## See Also

`tile:tile.actuator->microbit-v2.draw-image`
`tile:tile.actuator->microbit-v2.display-clear`
