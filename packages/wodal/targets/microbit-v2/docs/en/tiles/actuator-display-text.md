```brain noframe do
{ "tile": "${tileId}" }
```

# Display Text

Scrolls text or a number across the display.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.button-a"
      ],
      "do": [
        "tile.actuator->microbit-v2.display-scroll",
        "tile.literal->string:<string>->hi"
      ],
      "children": [],
      "comment": "When button A is pressed, shows hi."
    }
  ],
  "catalog": [
    {
      "version": 2,
      "kind": "literal",
      "tileId": "tile.literal->string:<string>->hi",
      "valueType": "string:<string>",
      "value": "hi",
      "valueLabel": "hi",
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
        "tile.actuator->microbit-v2.display-scroll",
        "tile.sensor->microbit-v2.temperature"
      ],
      "children": [],
      "comment": "When button B is pressed, shows the temperature."
    }
  ],
  "catalog": []
}
```

## Parameters

| Parameter | Type | Description |
| --- | --- | --- |
| (anonymous) | `String` | The text to show. Optional, defaults to the number or text the **WHEN** side returns, or to "hello" when there is none. |
| `tile:tile.modifier->microbit-v2.immediately` | Modifier | Lets a rule that keeps firing cut in too. Optional, defaults to waiting its turn. |
| `tile:tile.modifier->microbit-v2.in-background` | Modifier | Lets the rule go on at once. Optional, defaults to waiting. |

## Good to Know

- The display shows one thing at a time. A rule whose condition becomes true replaces what is showing. A rule that keeps firing waits until the display is free.
- A single character stands still for a moment instead of scrolling.

## See Also

`tile:tile.actuator->microbit-v2.draw-image`
`tile:tile.actuator->microbit-v2.display-clear`
`concept:sequencing`

```assistant
A rule whose condition has just become true takes the display: its text cuts off what is showing. While the display is busy, the text of a rule whose condition only stays true, an empty WHEN included, is dropped, and so is that of a step that follows one that took time. The rule holds until the text has finished showing: until then a rule under it or a THEN after it does not get its turn, and this rule cannot fire again. The exception is a rule with a button or gesture sensor in its own WHEN, or a THEN after such a rule, when it has no child rules and no THEN or ELSE after it: it does not hold, so the next press starts it again. Add "in background" to let any rule carry on, or "immediately" to cut in from a rule that only stays true.
```
