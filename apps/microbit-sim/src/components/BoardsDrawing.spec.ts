import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { type CardGround, cardBoardColorOf, cardGroundOf, darkCardBoards } from "../services/card-boards";
import { BoardsDrawing } from "./BoardsDrawing";

function draw(total: number, ground: CardGround = "blue"): string {
  return renderToStaticMarkup(createElement(BoardsDrawing, { ...darkCardBoards(total), ground, firstColor: "red" }));
}

describe("the boards on a card", () => {
  for (const [total, drawn, undrawn] of [
    [1, 1, undefined],
    [2, 2, undefined],
    [3, 3, undefined],
    [5, 3, "2"],
  ] as const) {
    test(`of ${total} micro:bits draws ${drawn}${undrawn ? `, and the number ${undrawn} for the rest` : ""}`, () => {
      const markup = draw(total);
      assert.equal(markup.split('role="img"').length - 1, drawn);
      assert.equal(markup.match(/data-undrawn="(\d+)"/)?.[1], undrawn);
      assert.doesNotMatch(markup, /<button/);
    });
  }

  test("take the colors in turn, from the one given", () => {
    const colors = [...draw(3).matchAll(/data-board-color="([a-z]+)"/g)].map((match) => match[1]);
    assert.deepEqual(colors, ["red", "blue", "yellow"]);
  });

  test("begin with a color that follows from the project's id, whatever the ground", () => {
    const ids = Array.from({ length: 200 }, (_, i) => `project-${i}`);
    assert.deepEqual(ids.map(cardBoardColorOf), ids.map(cardBoardColorOf));
    assert.equal(new Set(ids.map((id) => `${cardGroundOf(id)} ${cardBoardColorOf(id)}`)).size, 24);
  });

  test("stand on a ground that follows from the project's id, among several the theme defines", () => {
    const theme = readFileSync(new URL("../globals.css", import.meta.url), "utf8");
    const ids = Array.from({ length: 60 }, (_, i) => `project-${i}`);
    const grounds = new Set(ids.map(cardGroundOf));

    assert.deepEqual(ids.map(cardGroundOf), ids.map(cardGroundOf));
    assert.equal(grounds.size, 6);
    for (const ground of grounds) {
      const name = draw(1, ground).match(/bg-(card-ground-[a-z]+)/)?.[1];
      assert.ok(name && theme.includes(`--color-${name}:`));
    }
  });
});
