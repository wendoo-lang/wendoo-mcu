```brain noframe do
{ "tile": "${tileId}" }
```

# Twinkle

A sparkling built-in sound, about 7 seconds long.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.button-logo"
      ],
      "do": [
        "tile.actuator->microbit-v2.play-sound",
        "tile.literal->struct:<SoundEmoji>->twinkle"
      ],
      "children": [],
      "comment": "When the logo is touched, plays twinkle."
    }
  ],
  "catalog": []
}
```

## See Also

`tile:tile.actuator->microbit-v2.play-sound`
`tile:tile.literal->struct:<SoundEmoji>->soaring`
