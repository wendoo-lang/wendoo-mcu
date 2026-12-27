import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { allRequestsOf, problemsOf } from "@wendoo/assistant-trials";
import { CUTEBOT_EXT_COORDINATE, YAHBOOM_GAMEPAD_EXT_COORDINATE } from "@/services/microbit-extension-coordinates";
import { microbitTrials } from "./trials";

const { shelf } = microbitTrials;
const requests = allRequestsOf(microbitTrials);

test("the requests have names of their own", () => {
  assert.equal(new Set(requests.map(({ name }) => name)).size, requests.length);
});

test("a starting brain has the app's libraries on offer, and none installed", () => {
  const offered = shelf.open("smiley").libraryShelf!();
  for (const coordinate of [CUTEBOT_EXT_COORDINATE, YAHBOOM_GAMEPAD_EXT_COORDINATE]) {
    assert.equal(offered.find((entry) => entry.coordinate === coordinate)?.installed, false, coordinate);
  }
});

// One test for each entry of the lists a person writes in requests.ts.
describe("a request starts from a brain that runs, and expects tiles and rules that exist", () => {
  for (const request of requests) {
    test(request.name, () => {
      assert.deepEqual(problemsOf(request, shelf), []);
    });
  }
});
