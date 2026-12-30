```brain noframe when
{ "tile": "${tileId}" }
```

# Radio Receive Number

Returns a number that arrives over radio. The rule fires once for each one, and `tile:tile.out->number:<number>.value` holds it.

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

## Good to Know

- Both micro:bits need the same radio group. See `tile:tile.actuator->microbit-v2.set-radio-group`.
- Each rule receives one message on a frame. When several arrive together, the rest follow on the next frames.

## See Also

`tile:tile.out->number:<number>.value`
`tile:tile.out->number:<number>.rssi`
`tile:tile.actuator->microbit-v2.radio-send`
