```brain noframe when
{ "tile": "${tileId}" }
```

# Button

Returns true while a colored button on the gamepad is held down. Add a color to choose the button. Without one, any of the four counts.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "${tileId}",
        "tile.modifier->modifier.color.red"
      ],
      "do": [
        "tile.actuator->microbit-v2.draw-image",
        "tile.literal->struct:<Image>->heart"
      ],
      "children": [],
      "comment": "While the red button is down, shows a heart."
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
        "tile.modifier->modifier.color.blue",
        "tile.shaper->once"
      ],
      "do": [
        "tile.actuator->microbit-v2.play-sound",
        "tile.literal->struct:<SoundEmoji>->giggle"
      ],
      "children": [],
      "comment": "Each time the blue button is pressed, plays giggle once."
    }
  ],
  "catalog": []
}
```

## Modifiers

Add any of `tile:tile.modifier->modifier.color.red` `tile:tile.modifier->modifier.color.green` `tile:tile.modifier->modifier.color.blue` `tile:tile.modifier->modifier.color.yellow`. With more than one, the tile is true while any of those buttons is down.

## Good to Know

- The rule fires on every frame while the button is down. Add `tile:tile.shaper->once` to fire one time for each press.

## See Also

`tile:tile.sensor->wendoo-lang/lib-yahboom-gamepad:user.sensor.qyPhWctORp9bXYAc`
`tile:tile.sensor->wendoo-lang/lib-yahboom-gamepad:user.sensor.cz4jLqjYRy2bAwR3`
`tile:tile.shaper->once`

```assistant
The color words are any-of: place several and the tile is true while any of those buttons is held. It is a level, true every think a button stays down, not a press edge -- a rule on it fires every think of the hold; place "once" after it to act once per press. With no color word it reads "any button held".
```
