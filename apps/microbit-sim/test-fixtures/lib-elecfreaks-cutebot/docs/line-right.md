```brain noframe when
{ "tile": "${tileId}" }
```

# Cutebot Line (Right)

Returns true while the right line sensor, under the front of the Cutebot, is over a dark line. A modifier makes it return true only when the sensor moves onto the line, or off it.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->wendoo-lang/lib-elecfreaks-cutebot:user.sensor.aUEHmYVTGTY0ko0f"
      ],
      "do": [
        "tile.actuator->wendoo-lang/lib-elecfreaks-cutebot:user.actuator.YyDmW7SHlAHCNJIU",
        "tile.modifier->modifier.direction.left"
      ],
      "children": [],
      "comment": "While the left sensor is over the line, turns left."
    },
    {
      "version": 1,
      "when": [
        "${tileId}"
      ],
      "do": [
        "tile.actuator->wendoo-lang/lib-elecfreaks-cutebot:user.actuator.YyDmW7SHlAHCNJIU",
        "tile.modifier->modifier.direction.right"
      ],
      "children": [],
      "comment": "While the right one is, turns right. Together, the two rules follow a line."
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
        "tile.modifier->modifier.cutebot-line.found"
      ],
      "do": [
        "tile.actuator->microbit-v2.play-sound",
        "tile.literal->struct:<SoundEmoji>->giggle"
      ],
      "children": [],
      "comment": "Each time the sensor reaches a line, plays giggle."
    }
  ],
  "catalog": []
}
```

## Modifiers

Add one at most.

| Modifier | True |
| --- | --- |
| `tile:tile.modifier->modifier.cutebot-line.on` | On every frame while the sensor is over the line, the default |
| `tile:tile.modifier->modifier.cutebot-line.found` | On the frame it moves onto the line |
| `tile:tile.modifier->modifier.cutebot-line.lost` | On the frame it moves off the line |

## Good to Know

- Movement tiles work while their rule keeps firing, so `tile:tile.modifier->modifier.cutebot-line.found` and `tile:tile.modifier->modifier.cutebot-line.lost` move the robot only for a moment. Use them to count lines or play a sound.
- Add `tile:tile.shaper->invert` to fire while the sensor is off the line.

## See Also

`tile:tile.sensor->wendoo-lang/lib-elecfreaks-cutebot:user.sensor.aUEHmYVTGTY0ko0f`
`tile:tile.actuator->wendoo-lang/lib-elecfreaks-cutebot:user.actuator.YyDmW7SHlAHCNJIU`
`tile:tile.actuator->wendoo-lang/lib-elecfreaks-cutebot:user.actuator.U36vDJTcZtUzBsh8`

```assistant
Bare (or with "on") this is a level: true every think the sensor sits over the line. "found" and "lost" are one-think edges -- true only on the single think the sensor crossed onto or off the line -- so they fire a rule once per crossing; use them to count or react to crossings, and the level to steer while on the line. The sensor samples after rules run, so an edge is observed on the think after the crossing. The same words work on the left-side sensor. Join the left and right tiles with "and" in one WHEN to react when both sensors are over the line, and place "invert" after a tile for a level that is true while that sensor is off the line.
```
