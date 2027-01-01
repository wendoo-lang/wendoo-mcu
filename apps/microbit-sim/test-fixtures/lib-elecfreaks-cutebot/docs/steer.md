```brain noframe do
{ "tile": "${tileId}" }
```

# Cutebot Steer

Drives the Cutebot from a position, such as that of a gamepad stick. Up and down drive it forward and backward, and left and right turn it.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.radio-receive-buffer"
      ],
      "do": [
        "${tileId}"
      ],
      "children": [],
      "comment": "When a gamepad sends its stick position, drives where the stick points."
    }
  ],
  "catalog": []
}
```

## Parameters

| Parameter | Type | Description |
| --- | --- | --- |
| (anonymous) | `Position` | Where to go. The further from the center, the faster. Optional, defaults to the position from the **WHEN** side. |

## Driving with a Gamepad

The gamepad is a second micro:bit, with the Yahboom Gamepad library. It needs a rule that sends **stick position** with `tile:tile.actuator->microbit-v2.radio-send`. Both micro:bits need the same radio group.

## Good to Know

- Letting go of the stick stops the robot. So does losing the radio signal.
- Radio messages that are not positions do not move the robot.

## See Also

`tile:tile.actuator->wendoo-lang/lib-elecfreaks-cutebot:user.actuator.zClgsu5drwdekq7r`
`tile:tile.sensor->microbit-v2.radio-receive-buffer`
`tile:tile.actuator->microbit-v2.set-radio-group`

```assistant
Steer turns one position value into blended movement: the y axis feeds a straight drive and the x axis feeds a turn, both unscaled. It obeys the same per-think movement model as the other tiles -- the rule must keep firing to keep moving -- and blends with them. The canonical remote-control brain is one rule with the slot empty: WHEN "receive stick position" (gamepad library) DO "cutebot steer". Without that library on the robot, WHEN "radio receive buffer" works too: steer takes the WHEN result, a position or a received gamepad packet, which it decodes itself. A foreign packet, or a WHEN result that is no position, adds no movement and does not disturb other tiles; "decoded stick position" in the slot instead reads a foreign packet as the centered stick, a commanded stop.
```
