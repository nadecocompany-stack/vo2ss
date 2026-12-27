import assert from "node:assert/strict";
import { test } from "node:test";
import { oneVo2max } from "../../src/vo2ss/web/progress.js";

const of = (origin, value, usable) => ({ origin, value, usable });

test("one VO2max: the watch, else a hard effort, else the highest", () => {
  const [ride, run] = [of("estimate", 31, false), of("estimate", 36, false)];
  assert.equal(oneVo2max([ride, of("garmin", 53, true), run]).value, 53);
  assert.equal(oneVo2max([of("estimate", 45, true), of("estimate", 60, false)]).value, 45);
  assert.equal(oneVo2max([ride, run]).value, 36);
  assert.equal(oneVo2max([]), undefined);
});
