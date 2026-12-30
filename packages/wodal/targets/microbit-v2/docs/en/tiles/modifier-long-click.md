```brain noframe when
{ "tile": "${tileId}" }
```

# Long Click

Makes a button tile return true when the button comes up after a press of one second or longer.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.button-a",
        "tile.modifier->microbit-v2.long-click"
      ],
      "do": [
        "tile.actuator->microbit-v2.display-clear"
      ],
      "children": [],
      "comment": "When button A is let go after a long press, clears the display."
    }
  ],
  "catalog": []
}
```

The rule fires when the button is let go, not while it is still down.

## See Also

`tile:tile.modifier->microbit-v2.click`
`tile:tile.modifier->microbit-v2.held`
`tile:tile.sensor->microbit-v2.button-a`
