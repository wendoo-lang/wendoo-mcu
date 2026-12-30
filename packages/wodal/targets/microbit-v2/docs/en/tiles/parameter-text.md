```brain noframe do
{ "tile": "${tileId}" }
```

# Text

The text that `tile:tile.actuator->microbit-v2.display-scroll` shows. Place it right after that tile. Optional, defaults to the number or text the **WHEN** side returns, or to "hello" when there is none.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.button-a"
      ],
      "do": [
        "tile.actuator->microbit-v2.display-scroll",
        "tile.literal->string:<string>->hi"
      ],
      "children": [],
      "comment": "When button A is pressed, shows hi."
    }
  ],
  "catalog": [
    {
      "version": 2,
      "kind": "literal",
      "tileId": "tile.literal->string:<string>->hi",
      "valueType": "string:<string>",
      "value": "hi",
      "valueLabel": "hi",
      "displayFormat": "default"
    }
  ]
}
```

## See Also

`tile:tile.actuator->microbit-v2.display-scroll`
