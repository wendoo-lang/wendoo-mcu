```brain noframe when
{ "tile": "${tileId}" }
```

# Decoded Stick Position

Returns the stick position held in the bytes that `tile:tile.sensor->microbit-v2.radio-receive-buffer` receives. Most brains do not need it: `tile:tile.sensor->wendoo-lang/lib-yahboom-gamepad:user.sensor.tojMWwFmS0eDjcpH` receives and decodes in one tile.

```brain
{
  "ruleJsons": [
    {
      "version": 1,
      "when": [
        "tile.sensor->microbit-v2.radio-receive-buffer"
      ],
      "do": [
        "tile.actuator->microbit-v2.display-scroll",
        "${tileId}",
        "tile.accessor->struct:<wendoo-lang/lib-codal-position:/index.ts::Position>->x"
      ],
      "children": [],
      "comment": "When bytes arrive, shows how far left or right the stick is."
    }
  ],
  "catalog": []
}
```

## Good to Know

- It works only in a rule that receives bytes, as in the example.
- Bytes that did not come from a gamepad return 0 for both `tile:tile.accessor->struct:<wendoo-lang/lib-codal-position:/index.ts::Position>->x` and `tile:tile.accessor->struct:<wendoo-lang/lib-codal-position:/index.ts::Position>->y`, the same as a stick at rest.

## See Also

`tile:tile.sensor->wendoo-lang/lib-yahboom-gamepad:user.sensor.tojMWwFmS0eDjcpH`
`tile:tile.sensor->microbit-v2.radio-receive-buffer`
`tile:tile.sensor->wendoo-lang/lib-yahboom-gamepad:user.sensor.qyPhWctORp9bXYAc`

```assistant
Prefer "receive stick position", which needs no buffer. Place this one under a WHEN whose sensor produced a buffer ("radio receive buffer"): it reads that received value itself, and takes no argument of its own. It never fails: a missing, short, or foreign packet decodes to the centered (0, 0), the idle stick, so downstream math is always safe -- but that also means garbage radio traffic reads as "stick at rest", not as an error. Read the axes through the x and y accessor tiles.
```
