```brain noframe do
{ "tile": "${tileId}" }
```

# Cutebot Drive

Drives the Cutebot straight forward, or backward with a modifier. The robot moves while the rule keeps firing.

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

## Modifiers

All of them are optional. Without any, the robot drives forward at half speed.

| Modifier | Description |
| --- | --- |
| `tile:tile.modifier->modifier.direction.forward` | Forward, the default |
| `tile:tile.modifier->modifier.direction.backward` | Backward |
| `tile:tile.modifier->modifier.speed.quickly` | Faster. Place up to three for more speed. |
| `tile:tile.modifier->modifier.speed.slowly` | Slower. Place up to three for less speed. |

## Good to Know

- Movements that fire on the same frame are combined. Drive together with `tile:tile.actuator->wendoo-lang/lib-elecfreaks-cutebot:user.actuator.YyDmW7SHlAHCNJIU` makes a wide curve.
- With two or three `tile:tile.modifier->modifier.speed.slowly`, the motors may be too weak to move the robot.

## See Also

`tile:tile.actuator->wendoo-lang/lib-elecfreaks-cutebot:user.actuator.YyDmW7SHlAHCNJIU`
`tile:tile.actuator->wendoo-lang/lib-elecfreaks-cutebot:user.actuator.UnyIyxxcQ7EPnbAQ`
`tile:tile.actuator->wendoo-lang/lib-elecfreaks-cutebot:user.actuator.U36vDJTcZtUzBsh8`

```assistant
Movement is per-think: a rule keeps the robot driving by firing every think, and when no movement rule fires for a few thinks the robot stops on its own, so no stop rule is needed for that. Movement tiles firing in the same think blend by adding their wheel influences into one motion: two rules that drive forward go faster together, and forward with an equal backward cancels. "cutebot stop" discards them all. The rate words step a fixed ladder. More than one "slowly" is below what the motors need to start moving alone; it is useful as a fine trim blended with another movement. Do not sequence drive with "then" rules to make a path -- hold each leg with a firing rule and switch legs on a sensor or a variable.
```
