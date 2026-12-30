```brain noframe do
{ "tile": "${tileId}" }
```

# Received Value: Text

Returns the text that `tile:tile.sensor->microbit-v2.radio-receive-string` received. Use it in the rule with that tile, or in a child rule.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.radio-receive-string"
      ],
      "do": [
        "tile.actuator->microbit-v2.display-scroll",
        "tile.out->string:<string>.value"
      ],
      "children": [],
      "comment": "When text arrives, shows it."
    }
  ],
  "catalog": []
}
```

## See Also

`tile:tile.sensor->microbit-v2.radio-receive-string`
`tile:tile.out->number:<number>.rssi`
`tile:tile.actuator->microbit-v2.radio-send`
