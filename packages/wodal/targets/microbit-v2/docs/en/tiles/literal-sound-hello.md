```brain noframe do
{ "tile": "${tileId}" }
```

# Hello

A short built-in sound for a greeting. `tile:tile.actuator->microbit-v2.play-sound` plays it when you do not choose a sound.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->on-page-entered"
      ],
      "do": [
        "tile.actuator->microbit-v2.play-sound",
        "tile.literal->struct:<SoundEmoji>->hello"
      ],
      "children": [],
      "comment": "When the page starts, plays hello."
    }
  ],
  "catalog": []
}
```

## See Also

`tile:tile.actuator->microbit-v2.play-sound`
`tile:tile.literal->struct:<SoundEmoji>->happy`
