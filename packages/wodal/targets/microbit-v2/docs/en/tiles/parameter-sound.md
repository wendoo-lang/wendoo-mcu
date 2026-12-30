```brain noframe do
{ "tile": "${tileId}" }
```

# Sound

The sound that `tile:tile.actuator->microbit-v2.play-sound` plays. Place it right after that tile. Optional, defaults to `tile:tile.literal->struct:<SoundEmoji>->hello`.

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
