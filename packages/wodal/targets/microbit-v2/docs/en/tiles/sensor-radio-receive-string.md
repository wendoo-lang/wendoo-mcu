```brain noframe when
{ "tile": "${tileId}" }
```

# Radio Receive String

Returns text that arrives over radio. The rule fires once for each message, and `tile:tile.out->string:<string>.value` holds the text.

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

## Good to Know

- Both micro:bits need the same radio group. See `tile:tile.actuator->microbit-v2.set-radio-group`.
- Each rule receives one message on a frame. When several arrive together, the rest follow on the next frames.

## See Also

`tile:tile.out->string:<string>.value`
`tile:tile.out->number:<number>.rssi`
`tile:tile.actuator->microbit-v2.radio-send`
