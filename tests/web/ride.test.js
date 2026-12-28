// Riding indoors, without a screen and without a real trainer: the bytes, the forces, the roads and the file.
// The pretend trainer speaks the same bytes as a real one.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { describe, test } from "node:test";
import { sunlight } from "../../src/vo2ss/web/ride/air.js";
import * as ftms from "../../src/vo2ss/web/ride/ftms.js";
import { Land } from "../../src/vo2ss/web/ride/land.js";
import { eroded } from "../../src/vo2ss/web/ride/noise.js";
import { GEARS, Rider, airAt, gradeForGear, shelter } from "../../src/vo2ss/web/ride/physics.js";
import { Ride } from "../../src/vo2ss/web/ride/game.js";
import { amount, stepsOf, total, without } from "../../src/vo2ss/web/ride/own.js";
import { LAYOUT, PARTS, person } from "../../src/vo2ss/web/ride/person.js";
import { PretendTrainer, pretend } from "../../src/vo2ss/web/ride/pretend.js";
import { Record } from "../../src/vo2ss/web/ride/record.js";
import { ROADS, RoadProblem, fromPoints, road, spot } from "../../src/vo2ss/web/ride/route.js";
import { BONES, FOREARM, SHIN, THIGH, moved, pose } from "../../src/vo2ss/web/ride/skeleton.js";
import { HeartRate, Trainer } from "../../src/vo2ss/web/ride/trainer.js";
import { Workout } from "../../src/vo2ss/web/ride/workout.js";

const view = (...bytes) => new DataView(new Uint8Array(bytes).buffer);
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const near = (value, wanted, by) => assert.ok(Math.abs(value - wanted) <= by, `${value} is not ${wanted} ± ${by}`);
async function until(what, ms = 4000) {
  for (const end = Date.now() + ms; Date.now() < end; await wait(20)) if (what()) return;
  assert.fail(`Did not happen in time: ${what}`);
}

describe("the bytes of the Bluetooth standard", () => {
  test("a message from the trainer", () => {
    // speed 30.00 km/h, cadence 90, power 250
    assert.deepEqual(ftms.readBike(view(0x44, 0, 0xb8, 0x0b, 180, 0, 0xfa, 0)), { speed: 30 / 3.6, cadence: 90, power: 250 });
    // The resistance takes 2 bytes on one trainer and 1 on another. The power has to stay right.
    assert.equal(ftms.readBike(view(0x60, 0, 0, 0, 10, 0, 0xfa, 0)).power, 250);
    assert.equal(ftms.readBike(view(0x60, 0, 0, 0, 10, 0xfa, 0)).power, 250);
    // A message in two parts: this one has no speed.
    assert.deepEqual(ftms.readBike(view(0x41, 0, 0x2c, 1)), { power: 300 });
    // Everything at once, with a heart rate after the energy.
    assert.equal(ftms.readBike(view(0xfe, 0x03, 0, 0, 0, 0, 180, 0, 0, 0, 1, 2, 3, 4, 0, 200, 0, 0, 0, 0, 0, 0, 0, 0, 140)).heart, 140);
    // Broken off halfway: less, but nothing wrong.
    assert.deepEqual(ftms.readBike(view(0x44, 0, 0xb8, 0x0b, 180, 0, 0xfa)), { speed: 30 / 3.6, cadence: 90 });
  });
  test("a power meter and a heart rate strap", () => {
    const found = ftms.readPower(view(0x20, 0, 0xc8, 0, 5, 0, 0, 4));
    assert.deepEqual(found, { power: 200, crank: { turns: 5, time: 1024 } });
    assert.equal(ftms.cadenceBetween({ turns: 65535, time: 65024 }, { turns: 1, time: 512 }), 120); // over the edge of the counters
    assert.equal(ftms.cadenceBetween(found.crank, found.crank), null);
    assert.equal(ftms.readHeart(view(0, 150)), 150);
    assert.equal(ftms.readHeart(view(1, 0x2c, 1)), 300);
  });
  test("commands", () => {
    assert.deepEqual([...ftms.setPower(300)], [0x05, 0x2c, 1]);
    assert.deepEqual([...ftms.setPower(-50)], [0x05, 0, 0]);
    // 5% up, 2 m/s wind against, rolling 0.004, drag 0.19
    assert.deepEqual([...ftms.setRoad({ grade: 0.05, wind: 2, rolling: 0.004, drag: 0.19 })], [0x11, 0xd0, 7, 0xf4, 1, 40, 19]);
    assert.deepEqual([...ftms.setRoad({ grade: -0.05 })].slice(3, 5), [0x0c, 0xfe]);
    assert.deepEqual(ftms.readFeatures(view(0, 0, 0, 0, 8, 0x20, 0, 0)), { erg: true, hills: true });
  });
});

describe("the connection", () => {
  test("power comes in, and commands arrive", async () => {
    const device = new PretendTrainer({ perSecond: 20, short: true });
    const trainer = new Trainer(pretend(device));
    await trainer.connect();
    assert.equal(trainer.state, "on");
    await until(() => trainer.now("power") > 150 && trainer.now("cadence") > 80);
    trainer.road({ grade: 0.05 });
    await until(() => device.grade === 0.05);
    assert.deepEqual(device.log.slice(0, 2), [[0x00], [0x07]]); // asks for control first
    near(trainer.delay, 40, 35);
    trainer.hold(260);
    await until(() => device.target === 260);
    trainer.close();
    assert.equal(trainer.now("power"), null);
  });
  test("only the newest wish is sent, so nothing piles up", async () => {
    const device = new PretendTrainer();
    const trainer = new Trainer(pretend(device));
    await trainer.connect();
    for (let i = 1; i <= 100; i++) trainer.road({ grade: i / 1000 });
    await until(() => device.grade === 0.1);
    assert.ok(device.log.length <= 5, `${device.log.length} messages`);
    trainer.close();
  });
  test("it comes back after a lost signal, with the last command", async () => {
    const device = new PretendTrainer({ perSecond: 20 });
    const trainer = new Trainer(pretend(device));
    await trainer.connect();
    trainer.hold(210);
    await until(() => device.target === 210);
    device.vanish();
    device.target = null;
    assert.equal(trainer.state, "lost");
    await wait(300);
    device.away = false;
    await until(() => trainer.state === "on" && device.target === 210);
    trainer.close();
  });
  test("control that another app took is asked back", async () => {
    const device = new PretendTrainer();
    const trainer = new Trainer(pretend(device));
    await trainer.connect();
    trainer.hold(200);
    await until(() => device.target === 200);
    device.control = "somebody else";
    trainer.hold(220);
    await until(() => device.target === 220);
    trainer.close();
  });
  test("something that is no trainer says so", async () => {
    const gatt = { connect: async () => ({ getPrimaryService: async () => Promise.reject(new Error("no")) }), disconnect() {} };
    const strange = Object.assign(new EventTarget(), { gatt });
    await assert.rejects(new Trainer(pretend(strange)).connect(), /not a trainer/);
    await assert.rejects(new HeartRate(pretend(strange)).connect());
  });
});

describe("the forces", () => {
  const speedAt = (watts, grade, more = {}) => {
    const rider = new Rider({ weight: 75 });
    for (let i = 0; i < 120 * 400; i++) rider.step(1 / 120, watts, { grade, air: 1.2, ...more });
    return rider.speed;
  };
  test("speeds that riders know from outside", () => {
    near(speedAt(200, 0) * 3.6, 34, 1.5);
    near(speedAt(250, 0.08) * 3.6, 12.4, 0.8);
    near(speedAt(0, -0.08) * 3.6, 72, 5);
    assert.equal(speedAt(0, 0.05), 0);
  });
  test("the power that goes in comes out", () => {
    const rider = new Rider({ weight: 75 });
    const road = { grade: 0.04, air: 1.2 };
    for (let i = 0; i < 120 * 300; i++) rider.step(1 / 120, 240, road);
    near(rider.against(rider.speed, road) * rider.speed, 240 * 0.976, 1);
  });
  test("wind, height and shelter", () => {
    assert.ok(speedAt(200, 0, { wind: 5 }) < speedAt(200, 0) - 2);
    assert.ok(speedAt(200, 0, { cover: shelter(0.3) }) > speedAt(200, 0) + 1);
    assert.ok(shelter(-1) === 1 && shelter(20) === 1 && shelter(0) < 0.7);
    near(airAt(2000, 15) / airAt(0, 15), 0.79, 0.01);
  });
  test("a speed limit in a corner is braked for", () => {
    const rider = new Rider({ weight: 75 });
    rider.speed = 15;
    for (let i = 0; i < 480; i++) rider.step(1 / 120, 0, { grade: -0.06, air: 1.2 }, 6);
    near(rider.speed, 6, 0.6);
  });
  test("a bigger virtual gear is heavier, and the real one changes nothing", () => {
    const rider = new Rider({ weight: 75 });
    const real = 34 / 14;
    const road = { grade: 0.05, air: 1.2 };
    rider.speed = (80 / 60) * real * 2.105;
    const drag = 0.5 * 1.2 * rider.area;
    const grades = GEARS.map((gear) => gradeForGear({ rider, road, gear, real, cadence: 80, drag }));
    assert.ok(grades.every((grade, i) => !i || grade >= grades[i - 1]));
    near(gradeForGear({ rider, road, gear: real, real, cadence: 80, drag }), 0.05, 0.003);
  });
});

describe("the roads", () => {
  for (const id of ROADS)
    test(id, () => {
      const it = road(id);
      const whole = it.loop ? it.length : 2 * it.length;
      let before = spot(it, 0);
      for (let s = 0.5; s <= whole; s += 0.5) {
        const now = spot(it, s);
        const step = Math.hypot(now.x - before.x, now.z - before.z);
        assert.ok(step < 0.9, `a jump of ${step} m at ${s}`);
        assert.ok(Math.abs(now.grade) < 0.13 && Math.abs(now.grade - before.grade) < 0.01 + (it.loop ? 0 : 0.04), `slope ${now.grade} at ${s}`);
        assert.ok(now.most > 1.5 && Number.isFinite(now.fx));
        before = now;
      }
    });
  test("the land lies just under the whole road, also at its edges", () => {
    for (const id of ROADS) {
      const it = road(id);
      const land = new Land(it);
      for (let s = 20; s < it.length - 20; s += 97)
        for (const side of [-3.3, 0, 3.3]) {
          const { x, y, z } = spot(it, s, side);
          const under = y - land.at(x, z).height;
          assert.ok(under > 0 && under < 0.6, `${id} at ${s}: ${under}`);
        }
    }
  });
  test("your own road", () => {
    const line = (count, height = (i) => 50 + i / 10) => Array.from({ length: count }, (_, i) => [51 + i * 0.0002, 4, height(i)]);
    const it = fromPoints({ name: "Home", points: line(200) });
    near(it.length, 199 * 22.2, 60);
    near(it.grade[Math.round(it.n / 2)], 0.1 / 22.2, 0.001);
    assert.equal(it.loop, false);
    assert.ok(spot(it, it.length * 1.5).grade < 0); // and down again on the way back
    // A height that jumps up and down, as from a watch, must not shake the trainer.
    const rough = fromPoints({ points: line(200, (i) => 50 + (i % 2) * 3) });
    assert.ok(Math.max(...rough.grade.map(Math.abs)) < 0.06);
    assert.throws(() => fromPoints({ points: line(5) }), RoadProblem);
    assert.throws(() => fromPoints({ points: line(12) }), /shorter/);
    assert.throws(() => fromPoints({ points: line(200, () => NaN) }), /heights/);
  });
});

describe("a workout", () => {
  const steps = [{ name: "warm-up", seconds: 60, watts: 100, level: 0.5 }, { name: "work", seconds: 30, watts: 300, level: 1.1 }];
  test("holds the power of each part, a second early", () => {
    const work = new Workout({ steps });
    assert.equal(work.step(58, 90), 100);
    assert.equal(work.step(1.5, 90), 300);
    work.change(-0.05);
    near(work.step(5, 90), 285, 0.01);
    work.skip();
    assert.ok(work.done && work.step(1, 90) === null);
  });
  test("lets go when somebody gets stuck, and comes back", () => {
    const work = new Workout({ steps: [{ ...steps[1], seconds: 600 }] });
    let hold;
    for (let i = 0; i < 50; i++) hold = work.step(0.1, 40);
    assert.ok(hold < 150 && work.stuck);
    for (let i = 0; i < 100; i++) hold = work.step(0.1, 90);
    assert.equal(hold, 300);
  });
  test("without watts it only counts", () => {
    assert.equal(new Workout({ steps: [{ name: "work", seconds: 60, watts: null, level: 1 }] }).step(1, 90), null);
  });
});

test("the file can be read by the rest of VO-2SS", () => {
  const record = new Record({ name: "<The & pass>" });
  const start = Date.parse("2026-12-27T18:00:00Z");
  for (let i = 0; i < 1500; i++) record.add({ time: start + i * 1000, power: 200 + (i % 2) * 20, cadence: i % 7 ? 90 : null, heart: 140, speed: 8.33, distance: i * 8.33, height: 100 + i / 10 });
  const sum = record.sum();
  near(sum.power, 210, 0.1);
  near(sum.best20, 210, 0.1);
  near(sum.up, 150, 1);
  const python = process.env.PYTHON ?? join(import.meta.dirname, "../../.venv/bin/python");
  const read = `
import json, sys
from vo2ss.files import read_activity
[a] = read_activity(sys.stdin.buffer.read(), "ride.tcx")
print(json.dumps([a.sport, a.duration_s, a.distance_m, a.average("power"), a.average("hr"), a.average("cadence"), a.start.isoformat(), len(a.values("altitude"))]))`;
  const found = JSON.parse(execFileSync(python, ["-c", read], { input: record.tcx() }));
  assert.deepEqual(found, ["ride", 1499, sum.metres, 210, 140, 90, "2026-12-27T18:00:00+00:00", 1500]);
});

describe("light and land", () => {
  test("the sun is nearly white at midday and orange in the evening", () => {
    const [noon, evening] = [0.78, 0.13].map((up) => sunlight([Math.sqrt(1 - up * up), up, 0], 100, 2));
    assert.ok(noon[2] / noon[0] > 0.6);
    assert.ok(evening[2] / evening[0] < 0.35);
    assert.ok(noon.every((v, i) => v > evening[i]));
  });

  test("more air above you holds back more sunlight", () => {
    const [low, high] = [0, 2500].map((height) => sunlight([0.8, 0.6, 0], height, 2));
    assert.ok(high.every((v, i) => v > low[i]));
  });

  test("mountains have no holes, steps or broken numbers", () => {
    let before = eroded(0, 0.37);
    for (let i = 1; i < 20000; i++) {
      const here = eroded(i / 4000, 0.37);
      assert.ok(here >= 0 && here < 1.6);
      assert.ok(Math.abs(here - before) < 0.005, `a step at ${i / 4000}`);
      before = here;
    }
  });
});

describe("the rider", () => {
  const each = LAYOUT.reduce((a, b) => a + b);
  const made = person(2);
  const length = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));

  test("every part is there, and closed enough to draw", () => {
    for (const part of Object.keys(PARTS)) assert.ok(made.parts[part][1] > 0, part);
    assert.ok(made.numbers.every(Number.isFinite));
    assert.ok(Math.max(...made.index) < made.numbers.length / each);
  });

  test("each point follows real bones, and their weights are one together", () => {
    for (let i = 0; i < made.numbers.length; i += each) {
      const [a, b, c] = made.numbers.slice(i + 10, i + 13);
      assert.ok([a, b, c].every((bone) => bone >= 0 && bone < BONES.length));
      const [first, second] = made.numbers.slice(i + 14, i + 16);
      assert.ok(first >= 0 && second >= 0 && first + second <= 1.0001);
    }
  });

  test("in the pose of the model no bone moves", () => {
    const still = moved(pose({ crank: 2, both: true }), { x: 0, y: 0, z: 0, fx: 1, fz: 0 }, new Float32Array(BONES.length * 12));
    still.forEach((v, i) => near(v, [0, 5, 10].includes(i % 12) ? 1 : 0, 1e-5));
  });

  test("legs and arms keep their length, all the way around", () => {
    for (let crank = 0; crank < 6.3; crank += 0.1)
      for (const how of [{}, { standing: 1 }, { tuck: 1 }]) {
        const { frames, joints } = pose({ crank, ...how });
        for (const s of ["L", "R"]) {
          near(length(joints[`hip${s}`], joints[`knee${s}`]), THIGH, 0.002);
          near(length(joints[`knee${s}`], frames[`foot${s}`].at), SHIN, 0.012);
          const wrist = frames[`hand${s}`].at.map((v, i) => v - frames[`hand${s}`].axes[0][i] * 0.078 + frames[`hand${s}`].axes[1][i] * 0.026);
          near(length(joints[`elbow${s}`], wrist), FOREARM, 0.012);
        }
      }
  });
});

describe("training that follows you", () => {
  const work = (seconds, watts = 250) => ({ name: "work", seconds, level: watts / 250, watts });
  const ride = (workout, seconds, cadence, power = 250) => {
    let target = null;
    for (let i = 0; i < seconds; i++) target = workout.step(1, cadence, typeof power === "function" ? power(i) : power);
    return target;
  };

  test("slow legs make a hard part easier, and it comes back", () => {
    const workout = new Workout({ title: "", steps: [{ name: "warm-up", seconds: 60, level: 0.5, watts: 125 }, work(3000)], auto: true });
    ride(workout, 60, 92, 125);
    assert.equal(ride(workout, 10, 66), 250); // not at once
    near(ride(workout, 5, 66), 237.5, 0.1);
    ride(workout, 600, 66);
    near(workout.part, 0.75, 1e-6); // never less than three quarters
    ride(workout, 1500, 92);
    near(workout.part, 1, 1e-6);
  });

  test("it leaves the watts alone when that is chosen, or after your own choice", () => {
    const off = new Workout({ title: "", steps: [work(600)] });
    assert.equal(ride(off, 100, 60), 250);
    const own = new Workout({ title: "", steps: [work(600)], auto: true });
    own.change(-0.1);
    ride(own, 300, 90);
    near(own.part, 0.9, 1e-6); // the app only gives back what it took itself
  });

  const rampSteps = () => [
    { name: "warm-up", seconds: 60, level: 0.4, watts: 100 },
    ...Array.from({ length: 10 }, (_, n) => ({ name: "ramp", seconds: 60, level: (100 + 20 * n) / 250, watts: 100 + 20 * n })),
    { name: "cool-down", seconds: 300, level: 0.4, watts: 100 },
  ];

  test("a ramp test ends when the legs stop, with three quarters of the best minute", () => {
    const workout = new Workout({ title: "", steps: rampSteps(), test: "ramp", auto: true });
    ride(workout, 60, 90, 100);
    for (let n = 0; n < 6; n++) assert.equal(ride(workout, 60, 90, 100 + 20 * n), 100 + 20 * Math.min(9, n + (n < 9)));
    assert.equal(workout.result, null);
    ride(workout, 6, 40, 90);
    assert.equal(workout.result, Math.round(200 * 0.75));
    assert.equal(workout.at(workout.time).step.name, "cool-down");
  });

  test("saying you are done ends the ramp too", () => {
    const workout = new Workout({ title: "", steps: rampSteps(), test: "ramp" });
    ride(workout, 60, 90, 100);
    for (let n = 0; n < 5; n++) ride(workout, 60, 90, 100 + 20 * n);
    workout.skip();
    assert.equal(workout.result, Math.round(180 * 0.75));
  });

  test("a ramp of a few minutes says nothing about your FTP", () => {
    const workout = new Workout({ title: "", steps: rampSteps(), test: "ramp" });
    ride(workout, 60, 90, 100);
    ride(workout, 150, 90, 120);
    workout.skip();
    assert.equal(workout.result, null);
    assert.equal(workout.at(workout.time).step.name, "cool-down");
  });

  test("the 20 minute test counts only when you finish it", () => {
    const steps = [{ name: "warm-up", seconds: 60, level: 0.5, watts: 125 }, { name: "test", seconds: 1200, level: 1, watts: null }, { name: "cool-down", seconds: 60, level: 0.5, watts: 125 }];
    const whole = new Workout({ title: "", steps, test: "20min" });
    ride(whole, 60, 90, 125);
    assert.equal(ride(whole, 1100, 90, 260), null); // you choose the power
    assert.equal(whole.result, null);
    ride(whole, 100, 90, 260);
    assert.equal(whole.result, 247);
    const cut = new Workout({ title: "", steps, test: "20min" });
    ride(cut, 600, 90, 300);
    cut.skip();
    ride(cut, 30, 90, 100);
    assert.equal(cut.result, null);
  });
});

describe("your own workout and limits", () => {
  const ride = (workout, seconds, cadence, power = 200) => {
    let target = null;
    for (let i = 0; i < seconds; i++) target = workout.step(1, cadence, power);
    return target;
  };
  const own = () => ({ id: "1", name: "Mine", parts: [{ minutes: 10, watts: 120, cadence: 85 }, { minutes: 3, watts: 250, cadence: 90 }, { minutes: 2, watts: 130, cadence: null }], repeat: { from: 2, to: 3, times: 4 } });

  test("the parts become steps, with the block repeated", () => {
    const steps = stepsOf(own(), 250);
    assert.deepEqual(steps.map(({ watts }) => watts), [120, 250, 130, 250, 130, 250, 130, 250, 130]);
    assert.deepEqual([steps[1].seconds, steps[1].cadence, steps[1].level], [180, 90, 1]);
    const all = total(steps);
    assert.equal(all.seconds, 30 * 60);
    near(all.watts, (10 * 120 + 12 * 250 + 8 * 130) / 30, 1e-9);
  });

  test("a repeat stays inside the parts, and it never gets endless", () => {
    const one = own();
    one.parts.length = 1;
    assert.equal(stepsOf(one, 250).length, 4);
    assert.deepEqual(one.repeat, { from: 1, to: 1, times: 4 });
    const long = { ...own(), parts: [{ minutes: 180, watts: 100, cadence: null }], repeat: { from: 1, to: 1, times: 30 } };
    assert.equal(total(stepsOf(long, null)).seconds, 6 * 3600);
  });

  test("taking a part out keeps the repeat around the same parts", () => {
    assert.deepEqual(without(own(), 0).repeat, { from: 1, to: 2, times: 4 });
    assert.deepEqual(without(own(), 1).repeat, { from: 2, to: 2, times: 4 });
    assert.deepEqual(without(own(), 2).repeat, { from: 2, to: 2, times: 4 });
  });

  test("what you type becomes a number that can be right", () => {
    assert.deepEqual([amount("2,5", "minutes"), amount("0.1", "minutes"), amount("9000", "watts"), amount("", "cadence"), amount("abc", "watts", 100), amount("20", "cadence")], [2.5, 0.25, 800, null, 100, 60]);
  });

  test("it goes from part to part, with the watts and the cadence of each", () => {
    const workout = new Workout({ title: "Mine", steps: stepsOf(own(), 250), auto: true });
    assert.equal(ride(workout, 300, 85), 120);
    assert.equal(workout.aim(workout.at(workout.time).step), 85);
    assert.equal(ride(workout, 400, 90), 250);
    assert.equal(workout.aim(workout.at(workout.time).step), 90);
    assert.equal(workout.aim(workout.steps[2]), null);
  });

  test("after the last part it starts again, until you end it", () => {
    const steps = [{ name: "part 1", seconds: 60, watts: 100, level: 0.4 }, { name: "part 2", seconds: 30, watts: 200, level: 0.8 }];
    const workout = new Workout({ title: "", steps, loop: true });
    assert.equal(ride(workout, 80, 90), 200);
    assert.equal(workout.at(workout.time).next.name, "part 1");
    assert.equal(ride(workout, 9, 90), 100); // the trainer hears about the first part a second early
    assert.equal(workout.round, 1);
    ride(workout, 1, 90);
    assert.deepEqual([workout.round, workout.time, workout.done], [2, 0, false]);
    ride(workout, 180, 90);
    assert.equal(workout.round, 4);
    workout.skip();
    workout.skip();
    assert.deepEqual([workout.round, workout.at(workout.time).step.name], [5, "part 1"]);
    const test = new Workout({ title: "", steps, test: "20min", loop: true });
    ride(test, 100, 90);
    assert.ok(test.done);
  });

  test("never more than your limit, also when you ask for harder", () => {
    const workout = new Workout({ title: "", steps: stepsOf(own(), 250), most: 200 });
    assert.equal(ride(workout, 300, 85), 120);
    workout.change(0.3);
    near(ride(workout, 10, 85), 156, 1e-6);
    assert.equal(ride(workout, 400, 90), 200);
    const test = new Workout({ title: "", steps: [{ name: "ramp", seconds: 60, level: 1, watts: 300 }], test: "ramp", most: 200, cadence: 90 });
    assert.equal(ride(test, 10, 90, 300), 300);
    assert.equal(test.aim(test.steps[0]), null);
  });

  test("turning slowly on purpose is not slow", () => {
    const steps = [{ name: "part 1", seconds: 900, watts: 220, level: 0.9, cadence: 62 }];
    const workout = new Workout({ title: "", steps, auto: true });
    assert.equal(ride(workout, 300, 62), 220);
    ride(workout, 20, 56);
    assert.ok(workout.part < 1);
    ride(workout, 400, 62);
    near(workout.part, 1, 1e-6);
    ride(workout, 5, 40);
    assert.ok(workout.stuck);
    ride(workout, 20, 62);
    assert.ok(!workout.stuck);
  });

  test("over your limit a hill gets flatter, and it comes back", () => {
    const rider = { setup: { most: 200 }, shown: 260, relief: 0 };
    for (let i = 0; i < 8; i++) Ride.prototype.limit.call(rider);
    near(rider.relief, 0.048, 1e-9);
    rider.shown = 195;
    Ride.prototype.limit.call(rider);
    near(rider.relief, 0.048, 1e-9);
    rider.shown = 120;
    for (let i = 0; i < 60; i++) Ride.prototype.limit.call(rider);
    assert.equal(rider.relief, 0);
  });
});
