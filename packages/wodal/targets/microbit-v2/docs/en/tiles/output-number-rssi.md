```brain noframe do
{ "tile": "${tileId}" }
```

# Signal Strength

Returns how strong the signal of the radio message was, as a number below 0. The closer to 0, the stronger the signal. Use it in the rule with the receive tile, or in a child rule.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.radio-receive-string"
      ],
      "do": [],
      "children": [
        {
          "version": 1,
          "when": [
            "tile.out->number:<number>.rssi",
            "tile.op->gt",
            "tile.literal->number:<number>->-60"
          ],
          "do": [
            "tile.actuator->microbit-v2.draw-image",
            "tile.literal->struct:<Image>->heart"
          ],
          "children": [],
          "comment": "When it was strong, so the sender is probably close, draws a heart."
        }
      ],
      "comment": "When text arrives, checks how strong the signal was."
    }
  ],
  "catalog": [
    {
      "version": 2,
      "kind": "literal",
      "tileId": "tile.literal->number:<number>->-60",
      "valueType": "number:<number>",
      "value": -60,
      "valueLabel": "-60",
      "displayFormat": "default"
    }
  ]
}
```

In the simulator, every message has the same strength.

## See Also

`tile:tile.sensor->microbit-v2.radio-receive-number`
`tile:tile.sensor->microbit-v2.radio-receive-string`
