```brain noframe when
{ "tile": "${tileId}" }
```

# Button A+B

Returns true when buttons A and B are down together. A modifier chooses another event, such as holding them down.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.button-ab"
      ],
      "do": [
        "tile.actuator->microbit-v2.display-clear"
      ],
      "children": [],
      "comment": "When both buttons are down, clears the display."
    }
  ],
  "catalog": []
}
```

## Good to Know

- It takes the same modifiers as `tile:tile.sensor->microbit-v2.button-a`, and works as with `tile:tile.modifier->microbit-v2.pressed` without one.
- Rules with `tile:tile.sensor->microbit-v2.button-a` or `tile:tile.sensor->microbit-v2.button-b` fire too, because each button is also pressed.

## See Also

`tile:tile.sensor->microbit-v2.button-a`
`tile:tile.sensor->microbit-v2.button-b`
`tile:tile.sensor->microbit-v2.button-logo`
