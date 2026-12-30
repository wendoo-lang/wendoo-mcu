```brain noframe do
{ "tile": "${tileId}" }
```

# Sine

Gives `tile:tile.actuator->microbit-v2.play-tone` a sine wave, which sounds soft and smooth.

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
        "tile.modifier->microbit-v2.sine"
      ],
      "children": [],
      "comment": "When button A is pressed, plays a beep with a sine wave."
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
    }
  ]
}
```

## See Also

`tile:tile.actuator->microbit-v2.play-tone`
`tile:tile.modifier->microbit-v2.triangle`
