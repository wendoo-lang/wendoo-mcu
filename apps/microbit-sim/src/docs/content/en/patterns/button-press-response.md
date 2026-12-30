# Respond to a Button Press

Two rules that give each button a job: button A shows a message, and button B plays a sound.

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
    },
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.button-b"
      ],
      "do": [
        "tile.actuator->microbit-v2.play-sound",
        "tile.literal->struct:<SoundEmoji>->happy"
      ],
      "children": [],
      "comment": "When button B is pressed, plays happy."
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

Select **Copy** under the rules, and paste them into a page of your own brain.

## Try Changing It

- **Show an image.** Replace `tile:tile.actuator->microbit-v2.display-scroll` and its text with `tile:tile.actuator->microbit-v2.draw-image` and `tile:tile.literal->struct:<Image>->heart`.
- **Use one button for two things.** In the first rule, add `tile:tile.modifier->microbit-v2.click` after the button. In the second, use `tile:tile.sensor->microbit-v2.button-a` with `tile:tile.modifier->microbit-v2.long-click`.
- **Send it to another micro:bit.** Replace `tile:tile.actuator->microbit-v2.display-scroll` with `tile:tile.actuator->microbit-v2.radio-send`.

## See Also

`tile:tile.sensor->microbit-v2.button-a`
`tile:tile.actuator->microbit-v2.display-scroll`
`tile:tile.actuator->microbit-v2.play-sound`
