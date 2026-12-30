```brain noframe do
{ "tile": "${tileId}" }
```

# Clear Display

Turns off every LED of the display. Text or an image that is still showing stops.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.button-b"
      ],
      "do": [
        "tile.actuator->microbit-v2.display-clear"
      ],
      "children": [],
      "comment": "When button B is pressed, clears the display."
    }
  ],
  "catalog": []
}
```

## See Also

`tile:tile.actuator->microbit-v2.display-scroll`
`tile:tile.actuator->microbit-v2.draw-image`
