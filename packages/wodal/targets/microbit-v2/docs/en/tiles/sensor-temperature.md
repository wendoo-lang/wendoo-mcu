```brain noframe when
{ "tile": "${tileId}" }
```

# Temperature

Returns the temperature in degrees Celsius, as a whole number. It can be below 0.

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
        "tile.sensor->microbit-v2.temperature"
      ],
      "children": [],
      "comment": "When button A is pressed, shows the temperature."
    }
  ],
  "catalog": []
}
```

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.temperature",
        "tile.op->gt",
        "tile.literal->number:<number>->30"
      ],
      "do": [
        "tile.actuator->microbit-v2.draw-image",
        "tile.literal->struct:<Image>->sad"
      ],
      "children": [],
      "comment": "While it is warmer than 30 degrees, shows a sad face."
    }
  ],
  "catalog": [
    {
      "version": 2,
      "kind": "literal",
      "tileId": "tile.literal->number:<number>->30",
      "valueType": "number:<number>",
      "value": 30,
      "valueLabel": "30",
      "displayFormat": "default"
    }
  ]
}
```

## Good to Know

- The sensor is inside the micro:bit's processor, so it can read a few degrees warmer than the room.
- On the **WHEN** side, compare it with a number. On its own it counts as true at every temperature except 0.
- In the simulator, set the temperature in the **...** menu of the micro:bit.

## See Also

`tile:tile.sensor->microbit-v2.light-level`
`concept:operators`
