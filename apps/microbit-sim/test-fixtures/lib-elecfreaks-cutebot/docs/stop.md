```brain noframe do
{ "tile": "${tileId}" }
```

# Cutebot Stop

Stops the Cutebot at once, whatever other rules tell it to do. The robot stays still while the rule keeps firing.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [],
      "do": [
        "tile.actuator->wendoo-lang/lib-elecfreaks-cutebot:user.actuator.zClgsu5drwdekq7r"
      ],
      "children": [],
      "comment": "Drives forward on every frame."
    },
    {
      "version": 1,
      "when": [
        "tile.sensor->wendoo-lang/lib-elecfreaks-cutebot:user.sensor.aUEHmYVTGTY0ko0f"
      ],
      "do": [
        "${tileId}"
      ],
      "children": [],
      "comment": "While the left sensor is over a line, stops, though the first rule still fires."
    }
  ],
  "catalog": []
}
```

## Good to Know

- Most brains do not need it. The robot stops by itself when no rule moves it.
- The order of the rules does not matter. Stop wins even when it comes first.
- When its rule no longer fires, the other rules move the robot again.

## See Also

`tile:tile.actuator->wendoo-lang/lib-elecfreaks-cutebot:user.actuator.zClgsu5drwdekq7r`
`tile:tile.sensor->wendoo-lang/lib-elecfreaks-cutebot:user.sensor.aUEHmYVTGTY0ko0f`
`tile:tile.sensor->wendoo-lang/lib-elecfreaks-cutebot:user.sensor.O589P92kylCpz3tv`

```assistant
Stop is exclusive for its think: every movement influence commanded that think is discarded, whether it fired before or after the stop, and both wheels write zero at once. Movement resumes normally on the next think, so a stop rule must keep firing to hold the robot still: use a level condition, not "found" or "once". Use it as the safety rule that must win over every concurrently firing movement rule. It is not needed to end a movement: with no movement rule firing, the robot stops on its own.
```
