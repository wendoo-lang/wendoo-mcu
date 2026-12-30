```brain noframe do
{ "tile": "${tileId}" }
```

# Happy

A cheerful built-in sound, about a second long.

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
        "tile.literal->struct:<SoundEmoji>->happy"
      ],
      "children": [],
      "comment": "When button A is pressed, plays happy."
    }
  ],
  "catalog": []
}
```

## See Also

`tile:tile.actuator->microbit-v2.play-sound`
`tile:tile.literal->struct:<SoundEmoji>->giggle`
