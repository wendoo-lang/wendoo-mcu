```brain noframe when
{ "tile": "${tileId}" }
```

# Radio Receive Buffer

Returns raw bytes that arrive over radio, for tiles that read a format of their own, such as those of a gamepad library. The rule fires once for each message, and `tile:tile.out->buffer:<buffer>.value` holds the bytes.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.radio-receive-buffer"
      ],
      "do": [
        "tile.actuator->microbit-v2.draw-image",
        "tile.literal->struct:<Image>->heart"
      ],
      "children": [],
      "comment": "When bytes arrive, draws a heart."
    }
  ],
  "catalog": []
}
```

## Good to Know

- Both micro:bits need the same radio group. See `tile:tile.actuator->microbit-v2.set-radio-group`.
- Each rule receives one message on a frame. When several arrive together, the rest follow on the next frames.

## See Also

`tile:tile.out->buffer:<buffer>.value`
`tile:tile.out->number:<number>.rssi`
`tile:tile.actuator->microbit-v2.radio-send`
