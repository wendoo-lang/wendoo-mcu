```brain noframe when
{ "tile": "${tileId}" }
```

# Gesture

Returns true while the micro:bit is moved or held in a certain way. Without a modifier, it looks for a shake.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.gesture",
        "tile.modifier->microbit-v2.shake",
        "tile.shaper->once"
      ],
      "do": [
        "tile.actuator->microbit-v2.play-sound",
        "tile.literal->struct:<SoundEmoji>->giggle"
      ],
      "children": [],
      "comment": "When the micro:bit is shaken, plays giggle."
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
        "tile.sensor->microbit-v2.gesture",
        "tile.modifier->microbit-v2.tilt-left"
      ],
      "do": [
        "tile.actuator->microbit-v2.draw-image",
        "tile.literal->struct:<Image>->arrow-west"
      ],
      "children": [],
      "comment": "While it is tilted left, shows an arrow to the left."
    },
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.gesture",
        "tile.modifier->microbit-v2.tilt-right"
      ],
      "do": [
        "tile.actuator->microbit-v2.draw-image",
        "tile.literal->struct:<Image>->arrow-east"
      ],
      "children": [],
      "comment": "While it is tilted right, shows an arrow to the right."
    }
  ],
  "catalog": []
}
```

## Modifiers

Add one at most. Without any, the tile works as with `tile:tile.modifier->microbit-v2.shake`.

| Modifier | True while the micro:bit is |
| --- | --- |
| `tile:tile.modifier->microbit-v2.shake` | Shaken |
| `tile:tile.modifier->microbit-v2.tilt-left` `tile:tile.modifier->microbit-v2.tilt-right` | Tilted far over to that side |
| `tile:tile.modifier->microbit-v2.tilt-up` | Standing up, with the logo at the top |
| `tile:tile.modifier->microbit-v2.tilt-down` | Upside down, with the logo at the bottom |
| `tile:tile.modifier->microbit-v2.face-up` `tile:tile.modifier->microbit-v2.face-down` | Lying flat, with the display up or down |
| `tile:tile.modifier->microbit-v2.freefall` | Falling |

## Good to Know

- A small tilt does not count. The board has to be more than halfway to standing on its edge.
- The rule fires on every frame while the gesture lasts. Add `tile:tile.shaper->once` to fire one time.
- In the simulator, drag the joystick to tilt the micro:bit, or drag it quickly back and forth to shake it. Press the joystick for a list of all gestures.

## See Also

`tile:tile.sensor->microbit-v2.button-a`
`tile:tile.sensor->microbit-v2.light-level`
`tile:tile.shaper->once`
