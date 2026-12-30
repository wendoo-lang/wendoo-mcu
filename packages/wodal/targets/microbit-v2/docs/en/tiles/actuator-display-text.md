```brain noframe do
{ "tile": "${tileId}" }
```

# Display Text

Scrolls text or a number across the display. The rule waits until all of it has been shown.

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
| `tile:tile.modifier->microbit-v2.immediately` | Modifier | Cuts off what the display is showing. Optional, defaults to dropping the new text. |
| `tile:tile.modifier->microbit-v2.in-background` | Modifier | Lets the rule go on at once. Optional, defaults to waiting. |

## Good to Know

- The display shows one thing at a time. Text that starts while other text or an image is showing is dropped, unless it has `tile:tile.modifier->microbit-v2.immediately`.
- A single character stands still for a moment instead of scrolling.

## See Also

`tile:tile.actuator->microbit-v2.draw-image`
`tile:tile.actuator->microbit-v2.display-clear`
`concept:sequencing`

```assistant
The rule holds until the text has finished showing: until then a rule under it does not get its turn, and this rule cannot fire again. A show asked for while the display is busy is dropped; add "in background" to let the rule carry on, or "immediately" to cut off what the display is showing.
```
