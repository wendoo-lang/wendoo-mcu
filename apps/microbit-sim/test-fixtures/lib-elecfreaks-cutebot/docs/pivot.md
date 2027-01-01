```brain noframe do
{ "tile": "${tileId}" }
```

# Cutebot Pivot

Spins the Cutebot in place, to the right or to the left. It spins while the rule keeps firing.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->wendoo-lang/lib-elecfreaks-cutebot:user.sensor.aUEHmYVTGTY0ko0f"
      ],
      "do": [
        "${tileId}"
      ],
      "children": [],
      "comment": "While the left sensor is over a line, spins to the right, away from it."
    },
    {
      "version": 1,
      "trigger": "otherwise",
      "when": [],
      "do": [
        "tile.actuator->wendoo-lang/lib-elecfreaks-cutebot:user.actuator.zClgsu5drwdekq7r"
      ],
      "children": [],
      "comment": "On every other frame, drives forward."
    }
  ],
  "catalog": []
}
```

## Modifiers

All of them are optional. Without any, the robot spins right at half speed.

| Modifier | Description |
| --- | --- |
| `tile:tile.modifier->modifier.direction.right` | To the right, the default |
| `tile:tile.modifier->modifier.direction.left` | To the left |
| `tile:tile.modifier->modifier.speed.quickly` | Faster. Place up to three for more speed. |
| `tile:tile.modifier->modifier.speed.slowly` | Slower. Place up to three for less speed. |

## Good to Know

- The wheels turn in opposite directions. To turn while moving forward, use `tile:tile.actuator->wendoo-lang/lib-elecfreaks-cutebot:user.actuator.YyDmW7SHlAHCNJIU`.
- The robot cannot measure how far it has spun. End the spin with a sensor, as in the example, or after a time.

## See Also

`tile:tile.actuator->wendoo-lang/lib-elecfreaks-cutebot:user.actuator.YyDmW7SHlAHCNJIU`
`tile:tile.actuator->wendoo-lang/lib-elecfreaks-cutebot:user.actuator.zClgsu5drwdekq7r`
`tile:tile.actuator->wendoo-lang/lib-elecfreaks-cutebot:user.actuator.U36vDJTcZtUzBsh8`

```assistant
Pivot spins in place with no forward motion (the wheels counter-rotate); for a moving arc use "cutebot turn". Movement is per-think: the rule must keep firing to keep spinning, and a few silent thinks stop the robot. Pivoting blends additively with other movement tiles firing the same think, so pair it with a drive in an otherwise rule, not in a rule that fires beside it, to get a spin on the spot. There is no angle argument and no heading sensor: bound a spin with a sensor condition or a timed condition.
```
