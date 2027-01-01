```brain noframe do
{ "tile": "${tileId}" }
```

# Beep

Plays a tone at one pitch.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.button-a"
      ],
      "do": [
        "tile.actuator->microbit-v2.play-tone",
        "tile.literal->number:<number>->440",
        "tile.parameter->microbit-v2.duration",
        "tile.literal->number:<number>->0.1[time_seconds]",
        "tile.parameter->microbit-v2.volume",
        "tile.literal->number:<number>->0.3"
      ],
      "children": [],
      "comment": "When button A is pressed, plays a short, quiet beep."
    }
  ],
  "catalog": [
    {
      "version": 2,
      "kind": "literal",
      "tileId": "tile.literal->number:<number>->440",
      "valueType": "number:<number>",
      "value": 440,
      "valueLabel": "440",
      "displayFormat": "default"
    },
    {
      "version": 2,
      "kind": "literal",
      "tileId": "tile.literal->number:<number>->0.1[time_seconds]",
      "valueType": "number:<number>",
      "value": 0.1,
      "valueLabel": "0.1",
      "displayFormat": "time_seconds"
    },
    {
      "version": 2,
      "kind": "literal",
      "tileId": "tile.literal->number:<number>->0.3",
      "valueType": "number:<number>",
      "value": 0.3,
      "valueLabel": "0.3",
      "displayFormat": "default"
    }
  ]
}
```

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.button-b"
      ],
      "do": [
        "tile.actuator->microbit-v2.play-tone",
        "tile.literal->number:<number>->660",
        "tile.parameter->microbit-v2.duration",
        "tile.literal->number:<number>->0.2[time_seconds]"
      ],
      "children": [],
      "comment": "When button B is pressed, plays a beep."
    },
    {
      "version": 1,
      "trigger": "then",
      "when": [],
      "do": [
        "tile.actuator->microbit-v2.play-tone",
        "tile.literal->number:<number>->990",
        "tile.parameter->microbit-v2.duration",
        "tile.literal->number:<number>->0.2[time_seconds]"
      ],
      "children": [],
      "comment": "Then plays a higher one."
    }
  ],
  "catalog": [
    {
      "version": 2,
      "kind": "literal",
      "tileId": "tile.literal->number:<number>->660",
      "valueType": "number:<number>",
      "value": 660,
      "valueLabel": "660",
      "displayFormat": "default"
    },
    {
      "version": 2,
      "kind": "literal",
      "tileId": "tile.literal->number:<number>->0.2[time_seconds]",
      "valueType": "number:<number>",
      "value": 0.2,
      "valueLabel": "0.2",
      "displayFormat": "time_seconds"
    },
    {
      "version": 2,
      "kind": "literal",
      "tileId": "tile.literal->number:<number>->990",
      "valueType": "number:<number>",
      "value": 990,
      "valueLabel": "990",
      "displayFormat": "default"
    }
  ]
}
```

## Parameters

| Parameter | Type | Description |
| --- | --- | --- |
| (anonymous) | `Number` | The pitch, in hertz (Hz). A higher number is a higher tone, and `0` is silence. Optional, defaults to `880`. |
| `tile:tile.parameter->microbit-v2.duration` | `Number` | How long the tone lasts, in seconds. Optional, defaults to `0.5`. |
| `tile:tile.parameter->microbit-v2.volume` | `Number` | How loud it is, from 0 to 1. Optional, defaults to `1`. |
| `tile:tile.modifier->microbit-v2.square` `tile:tile.modifier->microbit-v2.sawtooth` `tile:tile.modifier->microbit-v2.sine` `tile:tile.modifier->microbit-v2.triangle` | Modifier | The wave shape, which changes how the tone sounds. Optional, defaults to `tile:tile.modifier->microbit-v2.triangle`. |
| `tile:tile.modifier->microbit-v2.immediately` | Modifier | Lets a rule that keeps firing cut in too. Optional, defaults to waiting its turn. |
| `tile:tile.modifier->microbit-v2.in-background` | Modifier | Lets the rule go on at once. Optional, defaults to waiting. |

## Good to Know

- The speaker plays one sound at a time. A rule whose condition becomes true cuts off the sound that is playing. A rule that keeps firing waits until the speaker is free.
- To put a pause between two beeps, play a tone with a pitch of 0.

## See Also

`tile:tile.actuator->microbit-v2.play-sound`
`concept:sequencing`

```assistant
A pitch of 0 plays silence for the duration, a rest. One wave-shape word (square / sawtooth / sine / triangle) picks the sound, triangle when none is given. A rule whose condition has just become true takes the speaker: its tone cuts off what is playing. While the speaker is busy, the tone of a rule whose condition only stays true, an empty WHEN included, is dropped, and so is that of a step that follows one that took time. The rule holds until the tone ends: until then a rule under it or a THEN after it does not get its turn, and this rule cannot fire again. The exception is a rule with a button or gesture sensor in its own WHEN, or a THEN after such a rule, when it has no child rules and no THEN or ELSE after it: it does not hold, so the next press starts it again. Add "in background" to let any rule carry on, or "immediately" to cut in from a rule that only stays true.
```
