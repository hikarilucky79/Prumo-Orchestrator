import { test } from "node:test";
import assert from "node:assert/strict";
import { sum } from "./sum.js";
test("sum handles negative values and zero", () => {
  assert.equal(sum(-2, 2), 0);
  assert.equal(sum(0, 3), 3);
});
