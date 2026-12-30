```brain noframe do
{ "tile": "${tileId}" }
```

# Immediately

Makes text, an image or a sound start at once, cutting off the one before it. Without it, one that starts while the display or the speaker is busy is dropped.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.button-a"
      ],
      "do": [
        "tile.actuator->microbit-v2.play-sound",
        "tile.literal->struct:<SoundEmoji>->soaring"
      ],
      "children": [],
      "comment": "When button A is pressed, plays soaring, a long sound."
    },
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.button-b"
      ],
      "do": [
        "tile.actuator->microbit-v2.play-sound",
        "tile.literal->struct:<SoundEmoji>->hello",
        "tile.modifier->microbit-v2.immediately"
      ],
      "children": [],
      "comment": "When button B is pressed, plays hello at once, even while soaring is playing."
    }
  ],
  "catalog": []
}
```

## See Also

`tile:tile.modifier->microbit-v2.in-background`
`tile:tile.actuator->microbit-v2.display-scroll`
`tile:tile.actuator->microbit-v2.draw-image`
`tile:tile.actuator->microbit-v2.play-sound`
