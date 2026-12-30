```brain noframe when
{ "tile": "${tileId}" }
```

# Logo

Returns true when the gold logo on the front of the micro:bit is touched. It works like a third button, and a modifier chooses another event, such as a long touch.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.button-logo"
      ],
      "do": [
        "tile.actuator->microbit-v2.play-sound",
        "tile.literal->struct:<SoundEmoji>->giggle"
      ],
      "children": [],
      "comment": "When the logo is touched, plays giggle."
    }
  ],
  "catalog": []
}
```

## Good to Know

- It takes the same modifiers as `tile:tile.sensor->microbit-v2.button-a`, and works as with `tile:tile.modifier->microbit-v2.pressed` without one.

## See Also

`tile:tile.sensor->microbit-v2.button-a`
`tile:tile.sensor->microbit-v2.button-b`
