```brain noframe do
{ "tile": "${tileId}" }
```

# Cutebot Turn

Turns the Cutebot right or left while moving forward, in a curve. It turns while the rule keeps firing.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->wendoo-lang/lib-elecfreaks-cutebot:user.sensor.aUEHmYVTGTY0ko0f"
      ],
      "do": [
        "${tileId}",
        "tile.modifier->modifier.direction.left"
      ],
      "children": [],
      "comment": "While the left sensor is over the line, turns left."
    },
    {
      "version": 1,
      "when": [
        "tile.sensor->wendoo-lang/lib-elecfreaks-cutebot:user.sensor.O589P92kylCpz3tv"
      ],
      "do": [
        "${tileId}",
        "tile.modifier->modifier.direction.right"
      ],
      "children": [],
      "comment": "While the right one is, turns right. Together, the two rules follow a line."
    }
  ],
  "catalog": []
}
```

## Modifiers

All of them are optional. Without any, the robot turns right at half speed.

| Modifier | Description |
| --- | --- |
| `tile:tile.modifier->modifier.direction.right` | To the right, the default |
| `tile:tile.modifier->modifier.direction.left` | To the left |
| `tile:tile.modifier->modifier.speed.quickly` | Faster. Place up to three for more speed. |
| `tile:tile.modifier->modifier.speed.slowly` | Slower. Place up to three for less speed. |

## Good to Know

- One wheel drives while the other stays still.
- For a wider curve, fire `tile:tile.actuator->wendoo-lang/lib-elecfreaks-cutebot:user.actuator.zClgsu5drwdekq7r` on the same frame. To turn without moving forward, use `tile:tile.actuator->wendoo-lang/lib-elecfreaks-cutebot:user.actuator.UnyIyxxcQ7EPnbAQ`.
- A left and a right turn on the same frame combine into driving straight.

## See Also

`tile:tile.actuator->wendoo-lang/lib-elecfreaks-cutebot:user.actuator.UnyIyxxcQ7EPnbAQ`
`tile:tile.actuator->wendoo-lang/lib-elecfreaks-cutebot:user.actuator.zClgsu5drwdekq7r`
`tile:tile.sensor->wendoo-lang/lib-elecfreaks-cutebot:user.sensor.aUEHmYVTGTY0ko0f`
`tile:tile.sensor->wendoo-lang/lib-elecfreaks-cutebot:user.sensor.O589P92kylCpz3tv`

```assistant
A turn alone creeps forward in an arc: the outer wheel drives while the inner wheel rests. For spinning on the spot use "cutebot pivot" instead. Turning blends with driving -- a rule firing "cutebot drive" and another firing "cutebot turn" in the same think steer the robot in a wider moving arc -- and equal left and right turns in one think cancel into driving straight. Movement is per-think: the rule must keep firing to keep turning, and a few silent thinks stop the robot, so a turn on a one-think condition such as "found" is only a twitch.
```
