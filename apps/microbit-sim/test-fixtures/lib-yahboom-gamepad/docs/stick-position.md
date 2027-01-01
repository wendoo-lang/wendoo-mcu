```brain noframe when
{ "tile": "${tileId}" }
```

# Stick Position

Returns how far the thumb stick on the gamepad is pushed, as a position. Its `tile:tile.accessor->struct:<wendoo-lang/lib-codal-position:/index.ts::Position>->x` is left to right and its `tile:tile.accessor->struct:<wendoo-lang/lib-codal-position:/index.ts::Position>->y` is down to up, each a number from -100 to 100.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [],
      "do": [
        "tile.actuator->microbit-v2.radio-send",
        "${tileId}"
      ],
      "children": [],
      "comment": "Sends the stick position over radio on every frame."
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
        "${tileId}",
        "tile.accessor->struct:<wendoo-lang/lib-codal-position:/index.ts::Position>->y",
        "tile.op->gt",
        "tile.literal->number:<number>->50"
      ],
      "do": [
        "tile.actuator->microbit-v2.draw-image",
        "tile.literal->struct:<Image>->arrow-north"
      ],
      "children": [],
      "comment": "While the stick is pushed more than halfway up, shows an up arrow."
    }
  ],
  "catalog": [
    {
      "version": 2,
      "kind": "literal",
      "tileId": "tile.literal->number:<number>->50",
      "valueType": "number:<number>",
      "value": 50,
      "valueLabel": "50",
      "displayFormat": "default"
    }
  ]
}
```

## Good to Know

- At rest, both numbers are 0.
- Compare `tile:tile.accessor->struct:<wendoo-lang/lib-codal-position:/index.ts::Position>->x` or `tile:tile.accessor->struct:<wendoo-lang/lib-codal-position:/index.ts::Position>->y` with a number, as in the second example. On its own, a position always counts as true.
- To use the position on another micro:bit, such as a robot, read it there with `tile:tile.sensor->wendoo-lang/lib-yahboom-gamepad:user.sensor.tojMWwFmS0eDjcpH`.

## See Also

`tile:tile.sensor->wendoo-lang/lib-yahboom-gamepad:user.sensor.tojMWwFmS0eDjcpH`
`tile:tile.sensor->wendoo-lang/lib-yahboom-gamepad:user.sensor.qyPhWctORp9bXYAc`
`tile:tile.actuator->microbit-v2.radio-send`

```assistant
Each evaluation samples the stick fresh, so the value is live in any expression with no radio needed. The centered dead zone reads exactly (0, 0) -- treat zero as "hands off". Read the axes through the x and y accessor tiles. A bare WHEN on it is always true, even at rest. Placing this value where a buffer is expected (like "radio send") encodes it as a gamepad packet automatically; there is no need to build bytes by hand. The other micro:bit reads it with "receive stick position".
```
