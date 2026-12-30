```brain noframe do
{ "tile": "${tileId}" }
```

# Set Radio Group

Chooses the radio group this micro:bit sends to and listens on. Micro:bits receive each other's messages only when their groups match.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->on-page-entered"
      ],
      "do": [
        "tile.actuator->microbit-v2.set-radio-group",
        "tile.literal->number:<number>->7"
      ],
      "children": [],
      "comment": "When the page starts, joins group 7."
    }
  ],
  "catalog": [
    {
      "version": 2,
      "kind": "literal",
      "tileId": "tile.literal->number:<number>->7",
      "valueType": "number:<number>",
      "value": 7,
      "valueLabel": "7",
      "displayFormat": "default"
    }
  ]
}
```

## Parameters

| Parameter | Type | Description |
| --- | --- | --- |
| (anonymous) | `Number` | The group, from 0 to 255. Optional, defaults to `0`. |

## Good to Know

- Every micro:bit starts in group 0. In a room with several projects, give each project a group of its own.

## See Also

`tile:tile.actuator->microbit-v2.radio-send`
`tile:tile.sensor->microbit-v2.radio-receive-number`
