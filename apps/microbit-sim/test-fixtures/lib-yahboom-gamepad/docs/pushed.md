```brain noframe when
{ "tile": "${tileId}" }
```

# Pushed

Lets a rule fire only while the thumb stick is pushed, in any direction. Place it after `tile:tile.sensor->wendoo-lang/lib-yahboom-gamepad:user.sensor.qyPhWctORp9bXYAc`.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->wendoo-lang/lib-yahboom-gamepad:user.sensor.qyPhWctORp9bXYAc",
        "${tileId}"
      ],
      "do": [
        "tile.actuator->microbit-v2.draw-image",
        "tile.literal->struct:<Image>->happy"
      ],
      "children": [],
      "comment": "While the stick is pushed any way, shows a happy face."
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
        "tile.sensor->wendoo-lang/lib-yahboom-gamepad:user.sensor.qyPhWctORp9bXYAc",
        "${tileId}",
        "tile.shaper->once"
      ],
      "do": [
        "tile.actuator->microbit-v2.play-sound",
        "tile.literal->struct:<SoundEmoji>->giggle"
      ],
      "children": [],
      "comment": "Each time the stick is pushed, plays giggle once."
    }
  ],
  "catalog": []
}
```

## Good to Know

- Even a small push counts. A direction, such as `tile:tile.modifier->modifier.direction.left`, needs the stick about halfway over.
- It also works after `tile:tile.sensor->wendoo-lang/lib-yahboom-gamepad:user.sensor.tojMWwFmS0eDjcpH`, for a stick on another micro:bit.

## See Also

`tile:tile.sensor->wendoo-lang/lib-yahboom-gamepad:user.sensor.qyPhWctORp9bXYAc`
`tile:tile.sensor->wendoo-lang/lib-yahboom-gamepad:user.sensor.tojMWwFmS0eDjcpH`
`tile:tile.shaper->once`

```assistant
A shaper on a position: it passes the position along while it is away from center and returns no value at exactly (0, 0). A bare WHEN on "stick" is always true, so "stick" "pushed" is how to say "when the stick is pushed". The position stays the WHEN result, so an action that takes one from the WHEN still gets it. To drive a robot, do not put it after "receive stick position": the centered position is what stops the robot at once. It is a level, true every think of the push; place "once" after it to act once per push.
```
