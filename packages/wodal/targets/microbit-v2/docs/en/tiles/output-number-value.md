```brain noframe do
{ "tile": "${tileId}" }
```

# Received Value: Number

Returns the number that `tile:tile.sensor->microbit-v2.radio-receive-number` received. Use it in the rule with that tile, or in a child rule.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.radio-receive-number"
      ],
      "do": [
        "tile.actuator->microbit-v2.display-scroll",
        "tile.out->number:<number>.value"
      ],
      "children": [],
      "comment": "When a number arrives, shows it."
    }
  ],
  "catalog": []
}
```

## See Also

`tile:tile.sensor->microbit-v2.radio-receive-number`
`tile:tile.out->number:<number>.rssi`
`tile:tile.actuator->microbit-v2.radio-send`
