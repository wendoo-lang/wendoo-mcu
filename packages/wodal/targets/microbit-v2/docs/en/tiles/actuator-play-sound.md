```brain noframe do
{ "tile": "${tileId}" }
```

# Play Sound

Plays one of the micro:bit's built-in sounds.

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
| `tile:tile.modifier->microbit-v2.immediately` | Modifier | Lets a rule that keeps firing cut in too. Optional, defaults to waiting its turn. |
| `tile:tile.modifier->microbit-v2.in-background` | Modifier | Lets the rule go on at once. Optional, defaults to waiting. |

## Good to Know

- The speaker plays one sound at a time. A rule whose condition becomes true cuts off the sound that is playing. A rule that keeps firing waits until the speaker is free.
- A rule that keeps firing repeats its sound. Add `tile:tile.shaper->once` to play it one time.

## See Also

`tile:tile.actuator->microbit-v2.play-tone`
`concept:sequencing`

```assistant
A rule whose condition has just become true takes the speaker: its sound cuts off what is playing. While the speaker is busy, the sound of a rule whose condition only stays true, an empty WHEN included, is dropped, and so is that of a step that follows one that took time. The rule holds until the sound has finished: until then a rule under it or a THEN after it does not get its turn, and this rule cannot fire again. The exception is a rule with a button or gesture sensor in its own WHEN, or a THEN after such a rule, when it has no child rules and no THEN or ELSE after it: it does not hold, so the next press starts it again. Add "in background" to let any rule carry on, or "immediately" to cut in from a rule that only stays true.
```
