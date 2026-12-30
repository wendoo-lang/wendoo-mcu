```brain noframe when
{ "tile": "${tileId}" }
```

# Held

Makes a button tile return true on every frame while the button is down.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.button-a",
        "tile.modifier->microbit-v2.held"
      ],
      "do": [
        "tile.actuator->microbit-v2.display-set-pixel",
        "tile.parameter->microbit-v2.x",
        "tile.literal->number:<number>->2",
        "tile.parameter->microbit-v2.y",
        "tile.literal->number:<number>->2"
      ],
      "children": [],
      "comment": "While button A is down, lights the LED in the middle."
    },
    {
      "version": 1,
      "trigger": "otherwise",
      "when": [],
      "do": [
        "tile.actuator->microbit-v2.display-set-pixel",
        "tile.parameter->microbit-v2.x",
        "tile.literal->number:<number>->2",
        "tile.parameter->microbit-v2.y",
        "tile.literal->number:<number>->2",
        "tile.parameter->microbit-v2.brightness",
        "tile.literal->number:<number>->0"
      ],
      "children": [],
      "comment": "Otherwise, turns it off."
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
      "tileId": "tile.literal->number:<number>->0",
      "valueType": "number:<number>",
      "value": 0,
      "valueLabel": "0",
      "displayFormat": "default"
    }
  ]
}
```

## See Also

`tile:tile.sensor->microbit-v2.button-a`
`tile:tile.modifier->microbit-v2.pressed`
`tile:tile.modifier->microbit-v2.long-click`
