```brain noframe do
{ "tile": "${tileId}" }
```

# Clear Display

Turns off every LED of the display.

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

```assistant
A rule whose condition has just become true clears the display at once, and ends the text or image showing. A rule whose condition only stays true, an empty WHEN or ELSE included, does nothing while text or an image is showing and clears once it has ended, so "ELSE clear display" does not wipe what another rule shows.
```
