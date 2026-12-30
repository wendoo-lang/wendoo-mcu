```brain noframe do
{ "tile": "${tileId}" }
```

# Sawtooth

Gives `tile:tile.actuator->microbit-v2.play-tone` a sawtooth wave, which sounds bright and buzzy.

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
        "tile.modifier->microbit-v2.sawtooth"
      ],
      "children": [],
      "comment": "When button A is pressed, plays a beep with a sawtooth wave."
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
`tile:tile.modifier->microbit-v2.square`
