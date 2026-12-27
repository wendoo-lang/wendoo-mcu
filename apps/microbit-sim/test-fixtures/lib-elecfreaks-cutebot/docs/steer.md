```brain noframe do
{ "tile": "${tileId}" }
```

# Cutebot steer

Drives the Cutebot from a position value.

---

Takes a position (both axes -100..100): its `y` axis (up positive) drives
forward or backward and its `x` axis (right positive) turns. Feed it the
gamepad `stick position` or `decoded stick position` to drive the robot from a
controller. Left empty, it uses the position the rule's WHEN side gives: a
`stick position`, or a gamepad packet from `radio receive buffer`. When the WHEN
side gives no position, it does nothing.

```assistant
Steer turns one position value into blended movement: the y axis feeds a straight drive and the x axis feeds a turn, both unscaled (-100..100). It obeys the same per-think movement model as the other tiles -- the rule must keep firing to keep moving -- and blends with them. The canonical remote-control brain is one rule: WHEN "radio receive buffer" DO "cutebot steer", its slot empty: it then takes the WHEN result, a position or a received gamepad packet, which it decodes itself. A foreign packet, or a WHEN result that is no position, adds no movement and does not disturb other tiles; "decoded stick position" in the slot instead reads a foreign packet as the centered stick, a commanded stop.
```
