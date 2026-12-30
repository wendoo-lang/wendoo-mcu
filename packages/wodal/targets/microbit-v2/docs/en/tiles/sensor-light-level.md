```brain noframe when
{ "tile": "${tileId}" }
```

# Light Level

Returns how bright the light on the display is, as a number from 0 for dark to 255 for bright.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.light-level",
        "tile.op->lt",
        "tile.literal->number:<number>->50"
      ],
      "do": [
        "tile.actuator->microbit-v2.draw-image",
        "tile.literal->struct:<Image>->heart"
      ],
      "children": [],
      "comment": "While it is dark, shows a heart."
    },
    {
      "version": 1,
      "trigger": "otherwise",
      "when": [],
      "do": [
        "tile.actuator->microbit-v2.display-clear"
      ],
      "children": [],
      "comment": "Otherwise, clears the display."
    }
  ],
  "catalog": [
    {
      "version": 2,
      "kind": "literal",
      "tileId": "tile.literal->number:<number>->50",
      "valueType": "number:<number>",
      "value": 50,
      "valueLabel": "50",
      "displayFormat": "default"
    }
  ]
}
```

## Good to Know

- Compare it with a number, as in the example. On its own it counts as true in any light at all.
- Near the number you compare with, the reading can flicker from one side to the other. `tile:tile.shaper->threshold` prevents that.
- In the simulator, set the level in the **...** menu of the micro:bit.

## See Also

`tile:tile.sensor->microbit-v2.temperature`
`tile:tile.shaper->threshold`
`concept:operators`
