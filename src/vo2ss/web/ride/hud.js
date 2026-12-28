// The numbers over the picture, and the keys.

import { button, capital, clock, dialog, h, s } from "../ui.js";
import { GEARS } from "./physics.js";

const NEAR = 5; // turns a minute from what you aim for that is still fine
const OFF_S = 10; // away from it this long, and the screen says so
const two = (value) => (value === null || value === undefined ? "–" : String(Math.round(value)));

/** The heights of a road as one line, with a point where you are. */
export function profile(road, { tall = 100 } = {}) {
  const [low, high] = [road.y.reduce((a, b) => Math.min(a, b), Infinity), road.y.reduce((a, b) => Math.max(a, b), -Infinity)];
  const room = Math.max(high - low, 60); // so a flat road also looks flat
  const Y = (v) => tall - 6 - ((v - low) / room) * (tall - 16);
  const count = 240;
  const line = Array.from({ length: count + 1 }, (_, i) => `${((i / count) * 1000).toFixed(1)} ${Y(road.y[Math.min(road.n - 1, Math.round((i / count) * (road.n - 1)))]).toFixed(1)}`).join("L");
  const shape = s("svg", { viewBox: `0 0 1000 ${tall}`, preserveAspectRatio: "none", class: "profile", "aria-hidden": "true" }, s("path", { d: `M${line}L1000 ${tall}L0 ${tall}Z`, class: "under" }), s("path", { d: `M${line}`, class: "over" }));
  const point = s("path", { class: "point" });
  shape.append(point);
  return { shape, move: (along) => point.setAttribute("d", `M${((along / road.length) * 1000).toFixed(1)} ${Y(road.y[Math.min(road.n - 1, Math.round(along / road.length * (road.n - 1)))]).toFixed(1)}h.01`) };
}

export class Hud {
  constructor(ride) {
    this.ride = ride;
    const number = (name, unit, kind = "") => {
      const value = h("b", {}, "–");
      const label = h("span", {}, name);
      return { value, label, box: h(`div.number${kind ? `.${kind}` : ""}`, {}, label, h("p", {}, value, h("small", {}, unit))) };
    };
    const n = (this.numbers = {
      power: number("Power", "W", "now"), cadence: number("Cadence", "rpm"), heart: number("Heart", "bpm"),
      speed: number("Speed", "km/h"), grade: number("Slope", "%"), distance: number("Distance", "km"), time: number("Time", ""),
    });
    this.canvas = h("canvas", { class: "road", "aria-label": `The road: ${ride.road.name}` });
    this.message = h("p.message", { role: "status" }, "Making the land");
    this.small = h("p.small", {});
    this.profile = profile(ride.road);
    this.gear = h("b", {}, "");
    this.gears = h("div.gears", {}, h("button", { type: "button", "aria-label": "Lighter gear", onclick: () => ride.shift(-1) }, "−"), h("p", {}, h("span", {}, "Gear"), this.gear), h("button", { type: "button", "aria-label": "Heavier gear", onclick: () => ride.shift(1) }, "+"));
    this.gears.hidden = ride.setup.gears !== "virtual";
    this.pauseButton = button("Pause", () => ride.pause());
    this.plan = this.steps();
    this.box = h(
      "section.ride-view",
      { "aria-label": "Ride" },
      this.canvas,
      h("div.ride-top", {}, h("div.panel", {}, n.time.box, n.distance.box), this.plan ?? h("div"), h("div.ride-buttons", {}, button("View", () => ride.turnCamera(), { title: "C" }), this.full(), this.pauseButton, button("End", () => this.end()))),
      this.message,
      h("div.ride-bottom", {}, h("div.ride-row", {}, h("div.panel", {}, n.power.box, n.cadence.box, n.heart.box, n.speed.box, n.grade.box), this.gears), this.profile.shape, this.small),
    );
    this.keys = (event) => this.key(event);
    addEventListener("keydown", this.keys);
    ride.root.append(this.box);
    document.documentElement.classList.add("riding");
  }

  full() {
    if (!document.fullscreenEnabled) return null;
    return button("Full screen", () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}), { title: "F" });
  }

  steps() {
    const { workout } = this.ride;
    if (!workout) return null;
    this.stepName = h("p", {});
    this.stepLeft = h("b", {});
    this.stepNext = h("p.soft", {});
    this.stepAt = h("i");
    const highest = Math.max(...workout.steps.map((step) => step.level));
    const bars = workout.steps.map((step) => h("span", { style: { "flex-grow": step.seconds, height: `${Math.min(100, Math.round((step.level / highest) * 100))}%` } }));
    this.easier = h("button", { type: "button", "aria-label": "Easier", onclick: () => this.ease(-0.05) }, "−");
    this.harder = h("button", { type: "button", "aria-label": "Harder", onclick: () => this.ease(0.05) }, "+");
    this.nextButton = h("button", { type: "button", onclick: () => workout.skip() }, "Next");
    return h("div.panel.steps-now", {}, h("div", {}, this.stepName, this.stepLeft), h("div.bars", {}, bars, this.stepAt), h("div", {}, this.stepNext, h("div.ease", {}, this.easier, this.harder, this.nextButton)));
  }

  ease(by) {
    if (this.ride.workout.test) return; // a test says how hard
    this.ride.workout.change(by);
    this.update();
  }

  key(event) {
    if (document.querySelector("dialog[open]") || event.metaKey || event.ctrlKey || event.altKey) return;
    const { ride } = this;
    const working = ride.workout && !ride.workout.done;
    const does = {
      " ": () => ride.pause(),
      c: () => ride.turnCamera(),
      f: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()),
      ArrowUp: () => (working ? this.ease(0.05) : ride.shift(1)),
      ArrowDown: () => (working ? this.ease(-0.05) : ride.shift(-1)),
      Escape: () => this.end(),
    }[event.key.length === 1 ? event.key.toLowerCase() : event.key];
    if (!does) return;
    event.preventDefault();
    does();
  }

  ready() {
    this.message.textContent = "";
    this.update();
  }

  flat(why) {
    this.box.classList.add("flat");
    this.message.textContent = `${why}. The trainer and the numbers still work.`;
  }

  update() {
    const { ride, numbers } = this;
    const { trainer, workout } = ride;
    const lost = trainer.state !== "on";
    const put = (name, text) => numbers[name].value.textContent !== text && (numbers[name].value.textContent = text);
    put("power", lost ? "–" : two(ride.shown));
    put("cadence", two(ride.cadence));
    put("heart", two(ride.beats));
    put("speed", (ride.rider.speed * 3.6).toFixed(1));
    put("grade", ((ride.here?.grade ?? 0) * 100).toFixed(1));
    put("distance", (ride.distance / 1000).toFixed(2));
    put("time", clock(ride.clock));
    this.aimAt(workout);
    this.gear.textContent = `${ride.gear + 1} / ${GEARS.length}`;
    this.pauseButton.textContent = ride.paused ? "Go on" : "Pause";
    this.profile.move(ride.here?.along ?? 0);
    if (workout) this.showStep(workout);
    const message = lost
      ? "No signal from the trainer. Trying again"
      : ride.paused
        ? "Paused"
        : !ride.going
          ? "Start pedalling"
          : workout?.result && !workout.done
            ? `Test done: an FTP of ${workout.result} W. Cool down, then press End`
            : workout?.test && !workout.result && workout.at(workout.time)?.step.name === "cool-down"
              ? "Too short to tell your FTP. Try again another day"
              : workout?.stuck
                ? "Pedal faster. The trainer lets go for a moment"
                : workout && workout.time - workout.eased < 6
                  ? "Your legs slowed, so it is a bit easier now"
                  : this.off > OFF_S && this.off < OFF_S + 6
                    ? `Turn ${ride.cadence < this.aim ? "faster" : "slower"}, to ${this.aim} a minute`
                    : !workout?.test && ride.relief > 0.005 && !ride.target
                      ? "Over your limit, so the hill is softer"
                      : "";
    if (this.message.textContent !== message && !this.box.classList.contains("flat")) this.message.textContent = message;
    this.small.textContent = [
      ride.fps ? `${Math.round(ride.fps)} pictures a second` : "",
      trainer.rate ? `${trainer.rate.toFixed(0)} power values a second` : "",
      trainer.delay !== null ? `trainer answers in ${Math.round(trainer.delay)} ms` : "",
      ride.conditions?.cover < 0.97 ? `${Math.round((1 - ride.conditions.cover) * 100)}% less air` : "",
    ].filter(Boolean).join("  ·  ");
  }

  /** The cadence to aim for, and how long you have been away from it. */
  aimAt(workout) {
    const { ride } = this;
    const step = workout?.at(workout.time)?.step;
    const aim = workout ? workout.aim(step) : (ride.setup.cadence ?? null);
    const now = performance.now();
    const passed = (now - (this.aimed ?? now)) / 1000;
    this.aimed = now;
    if (aim !== this.aim) this.off = 0;
    this.aim = aim;
    const { cadence } = this.numbers;
    cadence.label.textContent = aim ? `Cadence, aim ${aim}` : "Cadence";
    const away = Boolean(aim) && ride.going && !ride.paused && ride.cadence > 20 && Math.abs(ride.cadence - aim) > NEAR;
    this.off = away ? (this.off ?? 0) + passed : 0;
    cadence.box.classList.toggle("off", away);
  }

  showStep(workout) {
    const now = workout.at(workout.time);
    if (!now) {
      this.stepName.textContent = "The workout is done";
      this.stepLeft.textContent = "";
      this.stepNext.textContent = "Ride on, or end";
      return;
    }
    const { step, left, next } = now;
    const watts = (one) => [one.watts ? `${Math.round(workout.watts(one))} W` : one.effort, one.cadence ? `${one.cadence} rpm` : ""].filter(Boolean).join(", ");
    const names = { work: "Work", recover: "Recover", "warm-up": "Warm up", "cool-down": "Cool down", steady: "Steady", ramp: "Ramp", test: "Test" };
    this.easier.hidden = this.harder.hidden = Boolean(workout.test);
    this.nextButton.textContent = step.name === "ramp" ? "I am done" : "Next";
    this.nextButton.hidden = step.name === "test"; // skipping it would leave nothing to measure
    this.stepName.textContent = `${workout.round > 1 ? `Round ${workout.round}. ` : ""}${names[step.name] ?? capital(step.name)}, ${watts(step)}`;
    this.stepLeft.textContent = clock(Math.ceil(left));
    this.stepNext.textContent = `${next ? `Next: ${(names[next.name] ?? next.name).toLowerCase()}, ${watts(next)}` : "The last part"}${workout.part === 1 ? "" : `  (${Math.round(workout.part * 100)}%)`}`;
    this.stepAt.style.setProperty("left", `${(workout.time / workout.seconds) * 100}%`);
  }

  end() {
    const { ride } = this;
    if (document.querySelector("dialog[open]")) return;
    const was = ride.paused;
    ride.pause(true);
    let stop = false;
    dialog("End this ride?", (close) => [
      h("p", {}, ride.record.points.length ? `${clock(ride.clock)}, ${(ride.distance / 1000).toFixed(1)} km. It is saved in your training data.` : "Nothing is recorded yet."),
      h("div.actions", {}, button("End", () => ((stop = true), close()), { class: "main" }), button("Ride on", close)),
    ]).addEventListener("close", () => (stop ? ride.stop() : ride.pause(was)));
  }

  close() {
    removeEventListener("keydown", this.keys);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    document.documentElement.classList.remove("riding");
    this.box.remove();
  }
}
