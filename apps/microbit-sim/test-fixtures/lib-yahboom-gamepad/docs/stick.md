```brain noframe when
{ "tile": "${tileId}" }
```

# Stick

Returns how far the thumb stick on the gamepad is pushed, as a position. Its `tile:tile.accessor->struct:<wendoo-lang/lib-codal-position:/index.ts::Position>->x` is left to right and its `tile:tile.accessor->struct:<wendoo-lang/lib-codal-position:/index.ts::Position>->y` is down to up, each a number from -100 to 100. With a direction, such as `tile:tile.modifier->modifier.direction.left`, the rule fires only while the stick is pushed that way. Without one, it always fires, even at rest.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "${tileId}",
        "tile.modifier->modifier.direction.left"
      ],
      "do": [
        "tile.actuator->microbit-v2.draw-image",
        "tile.literal->struct:<Image>->arrow-west"
      ],
      "children": [],
      "comment": "While the stick is pushed left, shows an arrow to the left."
    },
    {
      "version": 1,
      "when": [
        "${tileId}",
        "tile.modifier->modifier.direction.right"
      ],
      "do": [
        "tile.actuator->microbit-v2.draw-image",
        "tile.literal->struct:<Image>->arrow-east"
      ],
      "children": [],
      "comment": "While it is pushed right, shows an arrow to the right."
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
      "when": [],
      "do": [
        "tile.actuator->microbit-v2.radio-send",
        "${tileId}"
      ],
      "children": [],
      "comment": "Sends the stick position over radio on every frame."
    }
  ],
  "catalog": []
}
```

## Modifiers

Add any of `tile:tile.modifier->modifier.direction.up` `tile:tile.modifier->modifier.direction.down` `tile:tile.modifier->modifier.direction.left` `tile:tile.modifier->modifier.direction.right`. With more than one, the rule fires while the stick points in any of those directions.

## Good to Know

- To fire only while the stick is pushed, no matter which way, add `tile:tile.shaper->wendoo-lang/lib-yahboom-gamepad:user.shaper.Kcca4U2rHqLmWkqF`.
- A rule with a direction fires on every frame while the stick is held there. Add `tile:tile.shaper->once` to fire one time for each push.
- The stick has to be pushed about halfway before a direction counts. Pushed diagonally, it counts as up or down.

## See Also

`tile:tile.shaper->wendoo-lang/lib-yahboom-gamepad:user.shaper.Kcca4U2rHqLmWkqF`
`tile:tile.sensor->wendoo-lang/lib-yahboom-gamepad:user.sensor.tojMWwFmS0eDjcpH`
`tile:tile.sensor->wendoo-lang/lib-yahboom-gamepad:user.sensor.bt6WY8kcZymPzSAA`
`tile:tile.actuator->microbit-v2.radio-send`

```assistant
Returns a position, sampled fresh each think. The direction words are any-of: with one or more, it returns the position only while the stick points in one of them, and no value otherwise, so the WHEN does not fire. With no word it returns the position even at rest, exactly (0, 0), so a bare WHEN on it is always true: for "when the stick is pushed", place "pushed" after it. The stick has at most one direction at a time (vertical wins over horizontal), and none while it is pressed in. A direction is a level, true every think it is held; place "once" after it to act once per push. Read the axes through the x and y accessor tiles for proportional control. Where a buffer is expected (like "radio send") it encodes itself as a gamepad packet; place it in the slot, since an empty "radio send" does not send a position. The other micro:bit reads it with "receive stick position".
```
