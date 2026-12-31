import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { kBoardColors } from "@/components/microbit-board/board-colors";
import { cardBoardColorOf } from "./card-boards";
import { parseBrainList } from "./project-io";
import { colorOfAddedMicrobit, microbitColorsOf, microbitLabel } from "./project-microbits";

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

describe("the label of a micro:bit", () => {
  const labels = (microbits: readonly { brainId: string }[]) =>
    microbits.map((microbit) => microbitLabel(microbit, microbits, microbit.brainId));

  it("is the brain's name, with a number counted within the brain where it has several", () => {
    const microbits = ["Buzzer", "Buzzer", "Bell", "Buzzer"].map((brainId) => ({ brainId }));
    assert.deepEqual(labels(microbits), ["Buzzer 1", "Buzzer 2", "Bell", "Buzzer 3"]);
  });

  it("closes up after a deletion", () => {
    const [first, second, third] = [{ brainId: "Buzzer" }, { brainId: "Buzzer" }, { brainId: "Buzzer" }];
    assert.deepEqual(labels([first!, third!]), ["Buzzer 1", "Buzzer 2"]);
    assert.deepEqual(labels([second!]), ["Buzzer"]);
  });
});
