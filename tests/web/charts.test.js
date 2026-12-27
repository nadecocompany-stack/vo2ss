import assert from "node:assert/strict";
import { test } from "node:test";
import { paceMarks, room, ticks } from "../../src/vo2ss/web/charts.js";

test("round steps on an axis", () => {
  assert.deepEqual(ticks(0, 100, 4), [0, 25, 50, 75, 100]);
  assert.deepEqual(ticks(-1.2, 1.1, 3), [-1, 0, 1]);
});

test("values that are the same every day still give an axis", () => {
  const [low, high] = room(1.6666666666666665, 1.6666666666666667);
  assert.ok(high - low > 0.3);
  assert.ok(ticks(low, high, 3).length < 8);
  assert.deepEqual(room(0, 0), [-0.12, 0.12]);
  assert.deepEqual(room(10, 20, true), [0, 21.2]);
});

test("round paces on an axis", () => {
  const shown = (low, high, metres) => paceMarks(low, high, metres).map((v) => Math.round((metres ?? 1000) / v));
  assert.deepEqual(shown(1000 / 365, 1000 / 295), [300, 330, 360]);
  assert.deepEqual(shown(100 / 131, 100 / 118, 100), [120, 125, 130]);
  assert.ok(shown(0, 5).length < 10);
});
