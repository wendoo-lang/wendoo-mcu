```brain noframe do
{ "tile": "${tileId}" }
```

# Volume

Sets how loud `tile:tile.actuator->microbit-v2.play-tone` is, from 0, which is silent, to 1. Optional, defaults to 1.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.button-a"
      ],
      "do": [
        "tile.actuator->microbit-v2.play-tone",
        "tile.literal->number:<number>->440",
        "tile.parameter->microbit-v2.volume",
        "tile.literal->number:<number>->0.2"
      ],
      "children": [],
      "comment": "When button A is pressed, plays a quiet beep."
    }
  ],
  "catalog": [
    {
      "version": 2,
      "kind": "literal",
      "tileId": "tile.literal->number:<number>->440",
      "valueType": "number:<number>",
      "value": 440,
      "valueLabel": "440",
      "displayFormat": "default"
    },
    {
      "version": 2,
      "kind": "literal",
      "tileId": "tile.literal->number:<number>->0.2",
      "valueType": "number:<number>",
      "value": 0.2,
      "valueLabel": "0.2",
      "displayFormat": "default"
    }
  ]
}
```

## See Also

`tile:tile.actuator->microbit-v2.play-tone`
