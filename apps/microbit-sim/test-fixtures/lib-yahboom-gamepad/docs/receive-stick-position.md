```brain noframe when
{ "tile": "${tileId}" }
```

# Receive Stick Position

Returns the `tile:tile.sensor->wendoo-lang/lib-yahboom-gamepad:user.sensor.cz4jLqjYRy2bAwR3` that a gamepad sends over radio. The rule fires each time one arrives.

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
      "comment": "When the gamepad's stick is pushed up, shows an up arrow."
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

## Driving a Robot

With the Cutebot library, put **cutebot drive** alone on the **DO** side. It uses the position that arrives, and the robot goes where the stick points. Letting go of the stick stops the robot.

## Good to Know

- The gamepad needs a rule that sends its `tile:tile.sensor->wendoo-lang/lib-yahboom-gamepad:user.sensor.cz4jLqjYRy2bAwR3` with `tile:tile.actuator->microbit-v2.radio-send`.
- Both micro:bits need the same radio group. See `tile:tile.actuator->microbit-v2.set-radio-group`.
- Other radio messages are ignored.

## See Also

`tile:tile.sensor->wendoo-lang/lib-yahboom-gamepad:user.sensor.cz4jLqjYRy2bAwR3`
`tile:tile.actuator->microbit-v2.radio-send`
`tile:tile.actuator->microbit-v2.set-radio-group`

```assistant
The canonical remote-control brain is one rule: WHEN "receive stick position" DO "cutebot drive" with its slot empty and no direction word; drive takes the position from the WHEN result. Prefer this over "radio receive buffer" with "decoded stick position". The sender runs "radio send" with "stick position" under an empty WHEN. It is an event, not a level: it fires only on a think when a position packet arrived, and a centered (0, 0) packet fires too. To react without a robot, follow it with the x or y accessor and a comparison in the WHEN. When several packets are waiting it gives the newest and drops the older ones. Text, numbers, and foreign packets never fire it. It goes only at the head of a WHEN.
```
