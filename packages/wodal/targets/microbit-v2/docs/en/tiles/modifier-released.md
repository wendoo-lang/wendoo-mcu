```brain noframe when
{ "tile": "${tileId}" }
```

# Released

Makes a button tile return true on the frame the button comes back up.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.button-a",
        "tile.modifier->microbit-v2.released"
      ],
      "do": [
        "tile.actuator->microbit-v2.play-sound",
        "tile.literal->struct:<SoundEmoji>->slide"
      ],
      "children": [],
      "comment": "When button A comes back up, plays slide."
    }
  ],
  "catalog": []
}
```

## See Also

`tile:tile.sensor->microbit-v2.button-a`
`tile:tile.modifier->microbit-v2.pressed`
`tile:tile.modifier->microbit-v2.click`
