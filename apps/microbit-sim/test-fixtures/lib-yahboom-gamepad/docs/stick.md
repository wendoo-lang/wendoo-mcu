```brain noframe when
{ "tile": "${tileId}" }
```

# Stick

Returns true while the thumb stick on the gamepad is pushed up, down, left or right. Add a direction to choose which. Without one, any direction counts.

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

## Modifiers

Add any of `tile:tile.modifier->modifier.direction.up` `tile:tile.modifier->modifier.direction.down` `tile:tile.modifier->modifier.direction.left` `tile:tile.modifier->modifier.direction.right`. With more than one, the tile is true while the stick points in any of those directions.

## Good to Know

- The stick has to be pushed about halfway before it counts.
- It points in one direction at a time. Pushed diagonally, it counts as up or down.
- To know how far the stick is pushed, use `tile:tile.sensor->wendoo-lang/lib-yahboom-gamepad:user.sensor.cz4jLqjYRy2bAwR3`.

## See Also

`tile:tile.sensor->wendoo-lang/lib-yahboom-gamepad:user.sensor.cz4jLqjYRy2bAwR3`
`tile:tile.sensor->wendoo-lang/lib-yahboom-gamepad:user.sensor.bt6WY8kcZymPzSAA`
`tile:tile.shaper->once`

```assistant
The direction words are any-of: place several and the tile is true while the stick matches any one of them. The stick reports at most one direction at a time (vertical wins over horizontal), and a pressed stick reports none -- every direction reads false while the stick is pressed. It is a level, true every think the stick is held over; place "once" after it to act once per push. This is the coarse thresholded reading; for proportional control read "stick position" instead.
```
