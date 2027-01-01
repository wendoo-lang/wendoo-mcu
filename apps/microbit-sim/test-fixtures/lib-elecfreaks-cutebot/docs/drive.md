```brain noframe do
{ "tile": "${tileId}" }
```

# Cutebot Drive

Drives the Cutebot forward or backward, or wherever a gamepad stick points. The robot moves while the rule keeps firing.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.button-a",
        "tile.modifier->microbit-v2.held"
      ],
      "do": [
        "${tileId}"
      ],
      "children": [],
      "comment": "While button A is down, drives forward."
    },
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.button-b",
        "tile.modifier->microbit-v2.held"
      ],
      "do": [
        "${tileId}",
        "tile.modifier->modifier.speed.slowly",
        "tile.modifier->modifier.direction.backward"
      ],
      "children": [],
      "comment": "While button B is down, backs up slowly."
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

## Modifiers

All of them are optional. Without any, the robot drives forward at half speed.

| Modifier | Description |
| --- | --- |
| `tile:tile.modifier->modifier.direction.forward` | Forward, the default |
| `tile:tile.modifier->modifier.direction.backward` | Backward |
| `tile:tile.modifier->modifier.speed.quickly` | Faster. Place up to three for more speed. |
| `tile:tile.modifier->modifier.speed.slowly` | Slower. Place up to three for less speed. |

## Parameters

| Parameter | Type | Description |
| --- | --- | --- |
| (anonymous) | `Position` | Where to drive. Up and down are forward and backward, left and right turn, and further from the center is faster. Optional, defaults to the position from the **WHEN** side, if there is one. |

## Driving with a Gamepad

The gamepad is a second micro:bit, with the Yahboom Gamepad library. It needs a rule that sends **stick position** with `tile:tile.actuator->microbit-v2.radio-send`. Both micro:bits need the same radio group.

## Good to Know

- Movements that fire on the same frame are combined. Drive together with `tile:tile.actuator->wendoo-lang/lib-elecfreaks-cutebot:user.actuator.YyDmW7SHlAHCNJIU` makes a wide curve.
- With two or three `tile:tile.modifier->modifier.speed.slowly`, the motors may be too weak to move the robot.

## See Also

`tile:tile.actuator->wendoo-lang/lib-elecfreaks-cutebot:user.actuator.YyDmW7SHlAHCNJIU`
`tile:tile.actuator->wendoo-lang/lib-elecfreaks-cutebot:user.actuator.UnyIyxxcQ7EPnbAQ`
`tile:tile.actuator->wendoo-lang/lib-elecfreaks-cutebot:user.actuator.U36vDJTcZtUzBsh8`
`tile:tile.actuator->microbit-v2.set-radio-group`

```assistant
With its slot empty, it follows the WHEN result if that is a position or a gamepad packet, and otherwise drives straight. Remote control is one rule: WHEN "receive stick position" (gamepad library; without it, "radio receive buffer") DO "cutebot drive". Any other buffer adds no movement. Comparing a position's x or y gives a Boolean, so the robot drives straight. "forward" and "backward" ignore the position; rate words scale it. The rule must fire every think to keep driving; a few silent thinks stop the robot, with no stop rule. Movements in one think add up: drive plus turn is an arc. More than one "slowly" alone may not start the motors. Do not chain drives with "then" to make a path: switch legs on a sensor or a variable.
```
