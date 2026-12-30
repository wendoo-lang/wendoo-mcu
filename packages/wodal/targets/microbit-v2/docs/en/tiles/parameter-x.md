```brain noframe do
{ "tile": "${tileId}" }
```

# X

Sets the column of the LED that `tile:tile.actuator->microbit-v2.display-set-pixel` changes, from 0 at the left to 4 at the right. Optional, defaults to 0.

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
        "tile.literal->number:<number>->4"
      ],
      "children": [],
      "comment": "When button A is pressed, lights the LED in the top right corner."
    }
  ],
  "catalog": [
    {
      "version": 2,
      "kind": "literal",
      "tileId": "tile.literal->number:<number>->4",
      "valueType": "number:<number>",
      "value": 4,
      "valueLabel": "4",
      "displayFormat": "default"
    }
  ]
}
```

## See Also

`tile:tile.actuator->microbit-v2.display-set-pixel`
`tile:tile.parameter->microbit-v2.y`
