```brain noframe do
{ "tile": "${tileId}" }
```

# Create an Image

Opens a grid where you draw an image of your own, and makes a tile of it. Use the tile wherever a built-in image fits, such as after `tile:tile.actuator->microbit-v2.draw-image`.

1. Choose a brightness with the slider.
2. Select an LED to light it, and select it again to turn it off.
3. Give the image a name.

## Good to Know

- Editing an image changes it everywhere it is used.
- To change it in one place only, choose **Duplicate...** in the tile's menu, and draw on the copy.

## See Also

`tile:tile.actuator->microbit-v2.draw-image`
`tile:tile.literal->struct:<Image>->heart`

```assistant
You can create an image: mint this factory through propose_edit, giving value and name together. The value is 25 hex digits, one per pixel of the 5x5 grid, rows left to right from the top row down -- 0 is dark, f is brightest, and a digit between is a dimmer pixel. The name is required; it is the word the image is listed under, and a mint without one is refused. The minted image joins the document group of read_catalog and works anywhere a built-in image does. Before minting, check read_catalog and read_project for an image that already fits -- built-in, drawn by the user, or minted earlier -- and reuse it by tile id. You cannot change an image's pixels after minting; to get a different picture, mint a new image under a new name. The person can edit any image in the grid editor; such an edit keeps the tile id and updates every placement at once.
```
