import assert from "node:assert/strict";
import { it } from "node:test";
import { fileStemOf } from "./file-names";

it("makes a file name of a person's name, or takes the one for nothing", () => {
  assert.equal(fileStemOf("Door bell!", "brain"), "Door-bell");
  assert.equal(fileStemOf(" a_b - c ", "brain"), "a_b---c");
  assert.equal(fileStemOf("!?", "brain"), "brain");
});
