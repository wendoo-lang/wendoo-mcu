import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { kBoardColors } from "@/components/microbit-board/board-colors";
import { cardBoardColorOf } from "./card-boards";
import { parseBrainList } from "./project-io";
import {
  colorOfAddedMicrobit,
  microbitColorsOf,
  microbitLabel,
  microbitLabelParts,
  newBrainName,
} from "./project-microbits";

describe("the stored brain list", () => {
  it("reads as no brains when absent or malformed", () => {
    for (const raw of [undefined, "", "{", "null", "[]", "3", '{"brains":3}', '{"brains":[null,3,{"id":3}]}']) {
      assert.deepEqual(parseBrainList(raw), { brains: [] }, raw);
    }
  });

  it("reads what is sound of a list that is malformed in part", () => {
    const brains = [
      { id: "a" },
      { id: "b", microbits: [null, { color: "red" }, { id: "one", color: "pink" }, { id: "two", color: "red" }] },
    ];
    assert.deepEqual(parseBrainList(JSON.stringify({ brains })), {
      brains: [
        { id: "a", microbits: [] },
        { id: "b", microbits: [{ id: "one" }, { id: "two", color: "red" }] },
      ],
    });
  });
});

describe("the colors of a project's micro:bits", () => {
  it("begin with the project's color and go on in turn, but for those stored", () => {
    for (const projectId of ["project-1", "project-2", "project-7"]) {
      const start = kBoardColors.indexOf(cardBoardColorOf(projectId));
      const inTurn = Array.from({ length: 5 }, (_, place) => kBoardColors[(start + place) % 4]);
      assert.deepEqual(microbitColorsOf(projectId, [{}, {}, {}, {}, {}]), inTurn);
      assert.deepEqual(microbitColorsOf(projectId, [{}, { color: "red" }, {}]), [inTurn[0], "red", inTurn[2]]);
    }
  });

  it("give an added one the color there is least of", () => {
    assert.equal(colorOfAddedMicrobit(["blue", "yellow", "red"]), "green");
    assert.equal(colorOfAddedMicrobit(["blue", "yellow", "green", "red", "blue", "green", "red"]), "yellow");
    assert.equal(colorOfAddedMicrobit([]), kBoardColors[0]);
  });
});

describe("the name of an added brain", () => {
  /** The names of `count` brains added one after another to those with `names`. */
  const addTo = (names: readonly string[], count: number, random?: () => number) => {
    const all = [...names];
    for (let i = 0; i < count; i++) {
      all.push(newBrainName(all, random));
    }
    return all.slice(names.length);
  };
  /** Every word there is, found by adding brains until a name has a number. */
  const words = (() => {
    const names = addTo([], 200);
    return names.slice(
      0,
      names.findIndex((name) => /\d/.test(name))
    );
  })();

  it("is a word that no brain has, whatever the case of its letters", () => {
    assert.ok(words.length > 1);
    assert.equal(new Set(words.map((word) => word.toLowerCase())).size, words.length);
    for (const last of words) {
      const others = words.filter((word) => word !== last);
      assert.equal(newBrainName(others.map((word) => word.toUpperCase())), last);
    }
  });

  it("is the word that the random source picks", () => {
    const picked = [0, 0.5, 0.999].map((value) => newBrainName([], () => value));
    assert.equal(new Set(picked).size, 3);
    assert.ok(picked.every((word) => words.includes(word)));
  });

  it("is a word with the smallest free number from 2 on where all are taken", () => {
    const first = newBrainName([], () => 0);
    assert.deepEqual(
      addTo(words, 3, () => 0),
      [2, 3, 4].map((number) => `${first} ${number}`)
    );
    assert.equal(
      newBrainName([...words, `${first} 3`.toLowerCase()], () => 0),
      `${first} 2`
    );
  });
});

describe("the label of a micro:bit", () => {
  const labels = (microbits: readonly { brainId: string }[]) =>
    microbits.map((microbit) => microbitLabel(microbitLabelParts(microbit, microbits, microbit.brainId)));

  it("is the brain's name, with a number counted within the brain where it has several", () => {
    const microbits = ["Buzzer", "Buzzer", "Bell", "Buzzer"].map((brainId) => ({ brainId }));
    assert.deepEqual(labels(microbits), ["Buzzer 1", "Buzzer 2", "Bell", "Buzzer 3"]);
  });

  it("has a # before the number where the brain's name ends in a digit", () => {
    assert.deepEqual(labels(["Player 1", "Player 1", "R2D", "R2D", "Player 2"].map((brainId) => ({ brainId }))), [
      "Player 1 #1",
      "Player 1 #2",
      "R2D 1",
      "R2D 2",
      "Player 2",
    ]);
  });

  it("closes up after a deletion", () => {
    const [first, second, third] = [{ brainId: "Buzzer" }, { brainId: "Buzzer" }, { brainId: "Buzzer" }];
    assert.deepEqual(labels([first!, third!]), ["Buzzer 1", "Buzzer 2"]);
    assert.deepEqual(labels([second!]), ["Buzzer"]);
  });
});
