```brain noframe do
{ "tile": "${tileId}" }
```

# Radio Send

Sends a number, text or a true or false value to every micro:bit on the same radio group.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.button-a"
      ],
      "do": [
        "tile.actuator->microbit-v2.radio-send",
        "tile.literal->string:<string>->hi"
      ],
      "children": [],
      "comment": "When button A is pressed, sends hi."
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
        "tile.sensor->sensor.timeout",
        "tile.literal->number:<number>->5[time_seconds]"
      ],
      "do": [
        "tile.actuator->microbit-v2.radio-send",
        "tile.sensor->microbit-v2.temperature"
      ],
      "children": [],
      "comment": "Every 5 seconds, sends the temperature."
    }
  ],
  "catalog": [
    {
      "version": 2,
      "kind": "literal",
      "tileId": "tile.literal->number:<number>->5[time_seconds]",
      "valueType": "number:<number>",
      "value": 5,
      "valueLabel": "5",
      "displayFormat": "time_seconds"
    }
  ]
}
```

## Parameters

| Parameter | Type | Description |
| --- | --- | --- |
| (anonymous) | `Number`, `String`, `Boolean` or `Buffer` | The value to send. Optional, defaults to the value the **WHEN** side returns. |

## Good to Know

- The other micro:bit needs a rule with the receive tile for that kind of value: `tile:tile.sensor->microbit-v2.radio-receive-number`, `tile:tile.sensor->microbit-v2.radio-receive-string` or `tile:tile.sensor->microbit-v2.radio-receive-buffer`.
- True arrives as the number 1, and false as 0.
- Text longer than 19 characters is cut off.
- A rule that fires on every frame sends on every frame. Use a press, `tile:tile.sensor->sensor.timeout` or `tile:tile.shaper->once` to send less often.

## See Also

`tile:tile.actuator->microbit-v2.set-radio-group`
`tile:tile.sensor->microbit-v2.radio-receive-number`
`tile:tile.sensor->microbit-v2.radio-receive-string`
