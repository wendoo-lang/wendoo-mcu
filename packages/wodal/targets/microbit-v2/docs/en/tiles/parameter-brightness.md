```brain noframe do
{ "tile": "${tileId}" }
```

# Brightness

Sets how bright `tile:tile.actuator->microbit-v2.display-set-pixel` makes the LED, from 0, which is off, to 255. Optional, defaults to 255.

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
        "tile.literal->number:<number>->2",
        "tile.parameter->microbit-v2.brightness",
        "tile.literal->number:<number>->40"
      ],
      "children": [],
      "comment": "When button A is pressed, lights the LED in the middle dimly."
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
    },
    {
      "version": 2,
      "kind": "literal",
      "tileId": "tile.literal->number:<number>->40",
      "valueType": "number:<number>",
      "value": 40,
      "valueLabel": "40",
      "displayFormat": "default"
    }
  ]
}
```

## See Also

`tile:tile.actuator->microbit-v2.display-set-pixel`
