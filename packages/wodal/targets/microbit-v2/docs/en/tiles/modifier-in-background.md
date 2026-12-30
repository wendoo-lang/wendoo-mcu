```brain noframe do
{ "tile": "${tileId}" }
```

# In Background

Lets the rule go on at once while the text, image or sound plays, instead of waiting for it to end.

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
        "tile.literal->struct:<SoundEmoji>->twinkle",
        "tile.modifier->microbit-v2.in-background"
      ],
      "children": [
        {
          "version": 1,
          "when": [],
          "do": [
            "tile.actuator->microbit-v2.draw-image",
            "tile.literal->struct:<Image>->heart"
          ],
          "children": [],
          "comment": "Draws a heart while the sound is still playing."
        }
      ],
      "comment": "When button A is pressed, starts to play twinkle."
    }
  ],
  "catalog": []
}
```

The display or the speaker is still busy until it ends. Another one started in that time is dropped, unless it has `tile:tile.modifier->microbit-v2.immediately`.

## See Also

`tile:tile.modifier->microbit-v2.immediately`
`tile:tile.actuator->microbit-v2.play-sound`
`concept:sequencing`
