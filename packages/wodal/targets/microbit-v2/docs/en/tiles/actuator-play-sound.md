```brain noframe do
{ "tile": "${tileId}" }
```

# Play Sound

Plays one of the micro:bit's built-in sounds. The rule waits until the sound ends.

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

## Parameters

| Parameter | Type | Description |
| --- | --- | --- |
| (anonymous) | `SoundEmoji` | The sound to play. Optional, defaults to `tile:tile.literal->struct:<SoundEmoji>->hello`. |
| `tile:tile.modifier->microbit-v2.immediately` | Modifier | Cuts off the sound that is playing. Optional, defaults to dropping the new sound. |
| `tile:tile.modifier->microbit-v2.in-background` | Modifier | Lets the rule go on at once. Optional, defaults to waiting. |

## Good to Know

- The speaker plays one sound at a time. A sound that starts while another is playing is dropped, unless it has `tile:tile.modifier->microbit-v2.immediately`.
- A rule that keeps firing repeats its sound. Add `tile:tile.shaper->once` to play it one time.

## See Also

`tile:tile.actuator->microbit-v2.play-tone`
`concept:sequencing`

```assistant
The rule holds until the sound has finished: until then a rule under it does not get its turn, and this rule cannot fire again. A sound asked for while another is playing is dropped; add "in background" to let the rule carry on, or "immediately" to cut off the sound that is playing.
```
