```brain noframe do
{ "tile": "${tileId}" }
```

# Sad

A drooping built-in sound, about a second and a half long.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.button-b"
      ],
      "do": [
        "tile.actuator->microbit-v2.play-sound",
        "tile.literal->struct:<SoundEmoji>->sad"
      ],
      "children": [],
      "comment": "When button B is pressed, plays sad."
    }
  ],
  "catalog": []
}
```

## See Also

`tile:tile.actuator->microbit-v2.play-sound`
`tile:tile.literal->struct:<SoundEmoji>->happy`
