```brain noframe when
{ "tile": "${tileId}" }
```

# Button A

Returns true when button A is pressed. A modifier chooses another event, such as a double click or holding the button down.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.button-a"
      ],
      "do": [
        "tile.actuator->microbit-v2.draw-image",
        "tile.literal->struct:<Image>->heart"
      ],
      "children": [],
      "comment": "When button A is pressed, draws a heart."
    }
  ],
  "catalog": []
}
```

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

## Modifiers

Add one at most. Without any, the tile works as with `tile:tile.modifier->microbit-v2.pressed`.

| Modifier | True |
| --- | --- |
| `tile:tile.modifier->microbit-v2.pressed` | On the frame the button goes down |
| `tile:tile.modifier->microbit-v2.released` | On the frame it comes back up |
| `tile:tile.modifier->microbit-v2.click` | When it comes up after less than a second |
| `tile:tile.modifier->microbit-v2.long-click` | When it comes up after a second or more |
| `tile:tile.modifier->microbit-v2.double-click` | On the second of two quick presses |
| `tile:tile.modifier->microbit-v2.held` | On every frame while it is down |

## See Also

`tile:tile.sensor->microbit-v2.button-b`
`tile:tile.sensor->microbit-v2.button-ab`
`tile:tile.sensor->microbit-v2.button-logo`
