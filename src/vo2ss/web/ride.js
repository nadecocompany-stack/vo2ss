// Riding indoors: connect a trainer, choose what and where, and go.

import * as keep from "./keep.js";
import { button, capital, choice, clock, count, dialog, field, giveFile, h, isoDay, minutes, say, section } from "./ui.js";
import { HeartRate, Trainer, canConnect } from "./ride/trainer.js";
import { PretendTrainer, pretend } from "./ride/pretend.js";
import { amount, example, stepsOf, total, without } from "./ride/own.js";
import { RoadProblem, ROADS, about, fromPoints, readGpx, road } from "./ride/route.js";

const USUAL = { road: "island", what: "workout", module: null, auto: "on", own: null, most: null, cadence: null, level: "planned", gears: "own", ring: 34, feel: 1, bike: 8, light: "noon", wind: 10, pace: null };
const SHORTEST_S = 60; // less is not worth keeping

// These stay when somebody looks at another page.
let trainer = null;
let heart = null;
let device = null; // only when it is a pretend trainer
let refresh = () => {};
const ready = (made) => (made.addEventListener("change", () => refresh()), made);

const STATES = { off: "Not connected", connecting: "Connecting", on: "Connected", lost: "Signal lost, trying again" };

async function connect(kind) {
  const made = kind === "heart" ? (heart ??= ready(new HeartRate(navigator.bluetooth))) : (trainer = device || !trainer ? ready(new Trainer(navigator.bluetooth)) : trainer);
  if (kind === "trainer") device = null;
  try {
    await made.connect();
  } catch (problem) {
    if (problem.name === "NotFoundError") return; // the person closed the list
    console.warn(problem);
    say(kind === "heart" ? "The strap did not answer. Is it on, and on your skin?" : "The trainer did not answer. Turn it on, and close other apps that use it, such as Zwift or MyWhoosh");
  }
}

async function tryOut() {
  trainer?.close();
  device = new PretendTrainer();
  trainer = ready(new Trainer(pretend(device)));
  await trainer.connect();
}

/** The parts about Bluetooth. They change while you look at them. */
function connections(ask) {
  const root = h("div");
  const draw = () => {
    const row = (name, made, sign, ...actions) => h("li", {}, h("span", {}, name, h("span.soft.under", {}, sign)), h("span.row", {}, actions));
    const words = (made) => (made && made.state !== "off" ? `${made.name}. ${STATES[made.state]}` : STATES.off);
    const on = (made) => made && made.state !== "off";
    root.replaceChildren(
      canConnect()
        ? h(
            "ul.list",
            {},
            row("Trainer", trainer, words(trainer), on(trainer) ? button("Disconnect", () => { trainer.close(); device = null; refresh(); }) : button("Connect trainer", () => connect("trainer"), { class: "main" })),
            row("Heart rate", heart, words(heart), on(heart) ? button("Disconnect", () => heart.close()) : button("Connect strap", () => connect("heart"))),
          )
        : h(
            "div",
            {},
            h("p", {}, "This browser cannot connect to a trainer."),
            h("p.soft", {}, "Chrome and Edge can. Safari and Firefox cannot."),
            h("p.ride-chrome", {}, button("Open VO-2SS in Chrome", async () => {
              const answer = await ask("open_chrome");
              say(answer.error ?? "VO-2SS is open in Chrome. Ride there");
            }, { class: "main" })),
          ),
      ...(canConnect() && !on(trainer) ? [h("p.note", {}, "Works with trainers that use Bluetooth FTMS, such as the Van Rysel D500 and the Wahoo KICKR CORE 2. Turn it on, turn the pedals, and close other apps that use it.")] : []),
      ...(on(trainer) && !device ? [] : [h("p", {}, device ? "This is a pretend trainer. Its rides are not saved. " : "", device ? null : h("button.plain", { type: "button", onclick: tryOut }, "Try it without a trainer"))]),
      ...(device ? [legs()] : []),
    );
  };
  refresh = () => root.isConnected && draw();
  draw();
  return root;
}

/** The legs of the pretend trainer. */
function legs() {
  const out = h("output", {}, `${device.legs} W`);
  const slider = h("input", { type: "range", min: 0, max: 500, step: 10, value: device.legs, id: "legs" });
  slider.addEventListener("input", () => {
    device.legs = Number(slider.value);
    out.textContent = `${slider.value} W`;
  });
  return h("div.time", {}, h("div", {}, h("label", { for: "legs" }, "How hard you push"), out), slider);
}

function finished({ record, name, saved, wrong, test }) {
  const sum = record.sum();
  const rows = [
    ["Time", clock(sum.seconds)], ["Distance", `${(sum.metres / 1000).toFixed(1)} km`], ["Climbed", `${Math.round(sum.up)} m`], ["Average speed", `${((sum.metres / sum.seconds) * 3.6).toFixed(1)} km/h`], ["Average power", `${Math.round(sum.power)} W`],
    ...(sum.best20 ? [["Best 20 min", `${Math.round(sum.best20)} W`]] : []), ...(sum.heart ? [["Heart rate", `${Math.round(sum.heart)} bpm`]] : []), ...(sum.cadence ? [["Turns per minute", String(Math.round(sum.cadence))]] : []), ["Work", `${Math.round(sum.kj)} kJ`],
  ];
  dialog("Your ride", (close) => [
    h("dl.tiles", {}, rows.map(([title, value]) => h("div", {}, h("dt", {}, title), h("dd", {}, h("b", {}, value))))),
    ...(test ? [newFtp(test)] : []),
    h("p", {}, saved ? "It is in your training data now. Get the file too if you want it in Strava or Garmin." : wrong),
    h("div.actions", {}, button("Get the file", () => giveFile(name, record.tcx(), "application/vnd.garmin.tcx+xml")), button("Close", close, { class: "main" })),
  ]);
}

/** What a test found. It only counts when you say so. */
function newFtp({ found, was, use }) {
  const take = button(`Use ${found} W as my FTP`, async () => {
    take.disabled = true;
    await use(found);
  }, { class: "main" });
  return h("div", {}, h("p", {}, `This test gives an FTP of ${found} W${was ? `. Until now it was ${was} W` : ""}.`), h("p", {}, take));
}

export async function ride({ ask, show, importFiles }) {
  const [data, kept, own, unsaved, ownWorkouts] = await Promise.all([ask("ride"), keep.get("ride-setup"), keep.get("roads"), keep.get("ride"), keep.get("workouts")]);
  if (data.error) throw new Error(data.error);
  const setup = { ...USUAL, ...kept };
  const mine = own ?? [];
  const workouts = ownWorkouts ?? [];
  const weight = data.weight ?? setup.weight ?? 75;
  const set = (changes) => {
    Object.assign(setup, changes);
    keep.put("ride-setup", setup);
  };
  const { Record } = await import("./ride/record.js");

  async function useFtp(found) {
    const answer = await ask("save", { ftp_w: String(found) });
    const wrong = answer.error ?? answer.wrong?.ftp_w;
    say(wrong ?? `Your FTP is ${found} W. The workouts follow it now`);
    if (!wrong) show({ stay: true });
  }

  async function save(record, result = null) {
    const name = `vo2ss-ride-${isoDay(new Date(record.points[0][0]))}.tcx`;
    const answer = await importFiles([new File([record.tcx()], name)]);
    const saved = Boolean(answer && !answer.errors.length && answer.added + answer.known);
    // Until it is really in the training data, the ride stays here.
    if (saved) await keep.remove("ride");
    const test = result ? { found: result, was: data.ftp, use: useFtp } : null;
    finished({ record, name, saved, test, wrong: "It could not be saved in your training data yet. It is still here: get the file, or save it later from this page." });
  }

  async function end(record, workout) {
    const real = !device;
    const result = workout?.result ?? null;
    if (real && record.points.length >= SHORTEST_S) await save(record, result);
    else {
      await keep.remove("ride");
      const found = result ? `The test gave ${result} W. ` : "";
      say(real ? "Shorter than a minute, so it is not saved" : `${found}A ride on the pretend trainer is not saved`);
    }
    show({ stay: true });
  }

  // --- what to ride

  const { rides, training } = data;
  if (!rides[setup.level]) setup.level = "planned";
  const chosenModule = () => training.modules.find(({ id }) => id === setup.module) ?? null;
  const ways = () => ({ ...(Object.keys(rides).length ? { workout: "Today's workout" } : {}), library: "Training", own: "My own", free: "Free ride" });
  const chosenOwn = () => workouts.find(({ id }) => id === setup.own) ?? null;
  const way = () => (ways()[setup.what] ? setup.what : "free");
  /** The workout to ride, or null for only the road. */
  const wants = () => {
    if (way() === "workout") return rides[setup.level];
    if (way() === "own" && chosenOwn() && !training.blocked) return { title: chosenOwn().name, steps: stepsOf(chosenOwn(), data.ftp) };
    const module = way() === "library" ? chosenModule() : null;
    return module?.steps.length ? module : null;
  };

  const capped = (watts) => Math.min(watts, setup.most ?? Infinity);
  const length = (steps) => steps.reduce((sum, step) => sum + step.seconds, 0);
  const partList = (steps) => {
    const parts = [...new Map(steps.map((step) => [`${step.name}${step.seconds}${step.level}`, step])).values()];
    return h("ul.list", {}, parts.map((step) => {
      const times = steps.filter((other) => other.name === step.name && other.seconds === step.seconds && other.level === step.level).length;
      return h("li", {}, h("span", {}, capital(step.name)), h("span.mono", {}, `${times > 1 ? `${times} × ` : ""}${minutes(step.seconds)} min${step.watts ? `, ${capped(step.watts)} W` : `, ${step.effort}`}`));
    }));
  };
  const rampList = (steps) => {
    const ramp = steps.filter((step) => step.name === "ramp");
    return h("ul.list", {}, h("li", {}, h("span", {}, "Warm up"), h("span.mono", {}, `${minutes(steps[0].seconds)} min, ${steps[0].watts} W`)), h("li", {}, h("span", {}, "Ramp"), h("span.mono", {}, `from ${ramp[0].watts} W, ${ramp[1].watts - ramp[0].watts} W more each minute`)), h("li", {}, h("span", {}, "Cool down"), h("span.mono", {}, `${minutes(steps.at(-1).seconds)} min`)));
  };

  const work = h("div.training");
  const card = (module) =>
    h("button.road-card", { type: "button", "aria-pressed": String(module.id === setup.module), onclick: () => (set({ module: module.id, road: module.road }), drawWork(), drawRoads()) }, h("b", {}, module.title), h("span", {}, module.text), module.steps.length && !module.test ? h("span.mono", {}, `${Math.round(length(module.steps) / 60)} min`) : null);

  const follows = () =>
    h("div.question", {}, h("p", {}, "Watts follow how you do", h("span.soft.under", {}, "When your legs slow down in a hard part, the target eases by 5%. It comes back when they recover.")), choice("Follow", { on: "On", off: "Off" }, setup.auto, (auto) => set({ auto })));

  function library() {
    if (training.blocked) return [h("p.soft", {}, training.blocked)];
    const module = chosenModule();
    const groups = [...new Set(training.modules.map(({ group }) => group))];
    return [
      training.caution ? h("p", {}, training.caution) : "",
      ...groups.flatMap((group) => [h("h3", {}, group), h("div.roads", { role: "group", "aria-label": group }, training.modules.filter((one) => one.group === group).map(card))]),
      ...(module
        ? [
            h("p", {}, module.title, h("span.soft.under", {}, module.text)),
            module.test === "ramp" ? rampList(module.steps) : module.steps.length ? partList(module.steps) : "",
            module.test
              ? h("p.note", {}, "A test asks everything you have. Only do it when you feel well and rested, and stop when something hurts, or you get dizzy or short of breath in a strange way.")
              : !module.steps.length
                ? h("p.note", {}, "No target: you choose how hard, and the trainer follows the road.")
                : h("p.note", {}, data.ftp ? `Watts from your FTP of ${data.ftp} W.` : "You have no FTP yet, so there are no watts. The ramp test finds it."),
            module.steps.length && !module.test && data.ftp ? follows() : "",
          ]
        : [h("p.note", {}, "Choose one. You can still pick another road below.")]),
    ];
  }

  /** Make a workout: a row for each part, and one block to repeat. */
  function maker() {
    if (training.blocked) return [h("p.soft", {}, training.blocked)];
    const now = chosenOwn();
    const save = () => keep.put("workouts", workouts);
    const again = () => (save(), drawWork());
    const cards = h("div.roads", { role: "group", "aria-label": "Your workouts" }, workouts.map((one) => h("button.road-card", { type: "button", "aria-pressed": String(one === now), onclick: () => (set({ own: one.id }), drawWork()) }, h("b", {}, one.name), h("span.mono", {}, `${Math.round(total(stepsOf(one, data.ftp)).seconds / 60)} min`))));
    const add = button(workouts.length ? "New workout" : "Make a workout", () => {
      const made = example(data.ftp, String(Date.now()));
      if (workouts.length) made.name += ` ${workouts.length + 1}`;
      workouts.push(made);
      set({ own: made.id });
      again();
    }, { class: now ? null : "main" });
    if (!now) return [h("p.soft", {}, "Say how many watts, for how long and how fast to turn the pedals. The trainer does the rest."), workouts.length ? cards : "", h("div.actions", {}, add)];

    const bars = h("div.bars");
    const sum = h("p", { role: "status" });
    const show = () => {
      const steps = stepsOf(now, data.ftp);
      const highest = Math.max(...steps.map(({ watts }) => watts));
      const { seconds, watts } = total(steps.map((step) => ({ ...step, watts: capped(step.watts) })));
      bars.replaceChildren(...steps.map((step) => h("span", { style: { "flex-grow": step.seconds, height: `${Math.round((capped(step.watts) / highest) * 100)}%` } })));
      const time = cards.children[workouts.indexOf(now)].querySelector(".mono");
      time.textContent = `${Math.round(seconds / 60)} min`;
      sum.textContent = `${clock(seconds)} in all, ${Math.round(watts)} W on average${setup.most && highest > setup.most ? `. Your limit keeps it at ${setup.most} W` : ""}`;
    };
    const cell = (value, kind, label, change, empty) => {
      const input = h("input", { type: "number", inputmode: "decimal", step: { minutes: 0.25, watts: 5 }[kind] ?? 1, value: value === null ? "" : String(value), "aria-label": label, placeholder: empty === null ? "any" : null });
      input.addEventListener("change", () => {
        const typed = amount(input.value, kind, empty);
        input.value = typed ?? "";
        change(typed);
        save();
        show();
      });
      return input;
    };
    const rows = now.parts.map((part, i) =>
      h(
        "li",
        {},
        h("b", {}, String(i + 1)),
        cell(part.minutes, "minutes", `Minutes of part ${i + 1}`, (v) => (part.minutes = v), 5),
        cell(part.watts, "watts", `Watts of part ${i + 1}`, (v) => (part.watts = v), 100),
        cell(part.cadence, "cadence", `Cadence of part ${i + 1}`, (v) => (part.cadence = v), null),
        h("button", { type: "button", "aria-label": `Move part ${i + 1} up`, disabled: i === 0, onclick: () => (now.parts.splice(i - 1, 0, ...now.parts.splice(i, 1)), again()) }, "↑"),
        h("button", { type: "button", "aria-label": `Remove part ${i + 1}`, disabled: now.parts.length === 1, onclick: () => (without(now, i), again()) }, "×"),
      ),
    );
    const spot = (key, label) => {
      const input = cell(now.repeat[key], "times", label, (v) => {
        now.repeat[key] = v;
        stepsOf(now); // keeps it inside the parts
        for (const [name, one] of Object.entries(spots)) one.value = String(now.repeat[name]);
      }, 1);
      return input;
    };
    const spots = { from: spot("from", "Repeat from part"), to: spot("to", "Repeat up to part"), times: spot("times", "How many times") };
    const name = h("input", { type: "text", maxlength: 40, value: now.name });
    name.addEventListener("change", () => ((now.name = name.value.trim() || "My workout"), again()));
    show();
    return [
      cards,
      h("div.actions", {}, add),
      h("div.fields", {}, field("Name", name)),
      h("ol.parts", {}, h("li", { "aria-hidden": "true" }, h("span"), ["Minutes", "Watts", "Cadence"].map((word) => h("span.label", {}, word)), h("span"), h("span")), rows),
      h("div.actions", {}, button("Add a part", () => (now.parts.push({ ...now.parts.at(-1) }), again()))),
      now.parts.length > 1 ? h("p.repeat", {}, "Ride part ", spots.from, " to ", spots.to, h("span", {}, " "), spots.times, " times") : "",
      bars,
      sum,
      h("p.note", {}, "Without a cadence you turn as fast as you like. 0.5 is half a minute. While you ride, − and + make everything easier or harder. After the last part it starts again, until you press End."),
      follows(),
      h("div.actions", {}, button("Delete this workout", () => (workouts.splice(workouts.indexOf(now), 1), set({ own: workouts.at(-1)?.id ?? null }), again()))),
    ];
  }

  function drawWork() {
    const planned = way() === "workout" ? rides[setup.level] : null;
    work.replaceChildren(
      choice("What to ride", ways(), way(), (what) => (set({ what }), drawWork())),
      ...(way() === "library" ? library() : []),
      ...(way() === "own" ? maker() : []),
      ...(planned
        ? [
            h("p", {}, planned.title, h("span.soft.under", {}, data.is_planned ? "From your advice for today." : `Your plan for today is: ${data.today.toLowerCase()}. This is what fits if you ride instead.`)),
            partList(planned.steps),
            Object.keys(rides).length > 1 ? choice("How hard", Object.fromEntries(["easier", "planned", "harder"].filter((k) => rides[k]).map((k) => [k, capital(k)])), setup.level, (level) => ((setup.level = level), drawWork())) : "",
            h("p.note", {}, data.ftp ? `The trainer holds the power for you, from your FTP of ${data.ftp} W.` : "Fill in your FTP in Settings, and the trainer holds the right power for you. Without it you only see how hard each part should feel."),
            data.ftp ? follows() : "",
          ]
        : []),
      ...(way() === "free" ? [h("p.soft", {}, data.state === "well" ? "You choose how hard. The trainer follows the hills." : "Your plan says rest until you are well.")] : []),
    );
  }

  // --- where to ride

  const roads = [...ROADS.map((id) => ({ ...about(id), make: () => road(id) })), ...mine.map((one, i) => ({ id: `own-${i}`, name: one.name, text: "Your own road", make: () => fromPoints(one), forget: () => mine.splice(i, 1) }))];
  if (!roads.some(({ id }) => id === setup.road)) setup.road = USUAL.road;
  const { profile } = await import("./ride/hud.js");
  const made = new Map();
  const build = (one) => (made.has(one.id) || made.set(one.id, one.make()), made.get(one.id));
  const cards = h("div.roads", { role: "group", "aria-label": "Road" });
  function drawRoads() {
    cards.replaceChildren(
      ...roads.map((one) => {
        const it = build(one);
        return h("button.road-card", { type: "button", "aria-pressed": String(one.id === setup.road), onclick: () => (set({ road: one.id }), drawRoads()) }, h("b", {}, one.name), h("span", {}, `${(it.length / 1000).toFixed(1)} km, ${Math.round(it.up)} m up`), profile(it, { tall: 160 }).shape, h("span", {}, one.text));
      }),
    );
  }
  drawRoads();
  drawWork();
  const choose = h("input", { type: "file", accept: ".gpx", hidden: true });
  choose.addEventListener("change", async () => {
    const [file] = choose.files;
    choose.value = "";
    if (!file) return;
    try {
      const read = readGpx(await file.text());
      read.name ||= file.name.replace(/\.gpx$/i, "");
      fromPoints(read); // says so if it is not a road
      mine.push(read);
      await keep.put("roads", mine);
      set({ road: `own-${mine.length - 1}` });
      show({ stay: true });
    } catch (problem) {
      if (!(problem instanceof RoadProblem)) throw problem;
      say(problem.message);
    }
  });
  const picked = roads.find(({ id }) => id === setup.road);

  // --- you and the bike

  const number = (name, value, { min, max, step = 1 }, change) => {
    const input = h("input", { type: "number", inputmode: "decimal", min, max, step, value: String(value) });
    input.addEventListener("change", () => {
      const now = Math.min(max, Math.max(min, Number(input.value) || value));
      input.value = String(now);
      change(now);
    });
    return field(name, input);
  };
  const ring = number("Teeth on your front ring", setup.ring, { min: 24, max: 60 }, (now) => set({ ring: now }));
  ring.hidden = setup.gears !== "virtual";
  const pacer = number("Power of your partner, W", setup.pace ?? Math.round((data.ftp ?? 200) * 0.7), { min: 50, max: 600, step: 5 }, (pace) => set({ pace }));
  pacer.hidden = !setup.pace;
  let kilos = weight;
  /** A number that may stay empty. */
  const limit = (name, key, kind, note) => {
    const input = h("input", { type: "number", inputmode: "numeric", step: { watts: 5 }[kind] ?? 1, value: setup[key] ? String(setup[key]) : "", placeholder: "none" });
    input.addEventListener("change", () => {
      set({ [key]: amount(input.value, kind) });
      input.value = setup[key] ?? "";
      drawWork();
    });
    return field(name, input, note);
  };

  const start = button("Start", async () => {
    if (!trainer || trainer.state !== "on") return say("Connect a trainer first, or try it without one");
    if (way() === "library" && !chosenModule()) return say("Choose a training first, or take a free ride");
    if (way() === "own" && training.blocked) return say(training.blocked);
    if (way() === "own" && !chosenOwn()) return say("Make a workout first, or take a free ride");
    if (way() === "own" && !trainer.can.erg) say("This trainer cannot hold a power, so follow the watts on the screen yourself");
    if (wants()?.test === "ramp" && !trainer.can.erg) return say("This trainer cannot hold a power, so take the 20 minute test");
    start.disabled = true;
    try {
      const { Ride } = await import("./ride/game.js");
      const now = new Ride({
        root: document.body, trainer, heart, workout: wants(), done: end,
        road: build(roads.find(({ id }) => id === setup.road)),
        setup: { ...setup, weight: kilos },
      });
      await now.start();
    } finally {
      start.disabled = false;
    }
  }, { class: "main" });

  const left = unsaved?.points?.length >= SHORTEST_S ? new Record(unsaved) : null;
  return [
    h("div.top", {}, h("h1", {}, "Ride indoors"), h("p.what.soft", {}, "Real hills on your trainer, and your ride goes straight into your training data."), h("div.actions", {}, h("a.btn", { href: "#progress/rides" }, "All your rides"))),
    ...(left
      ? [section("A ride that is not saved", null, h("p", {}, `${count(Math.round(left.points.length / 60), "minute")}, on ${new Date(left.points[0][0]).toLocaleString("en-GB", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}.`), h("div.actions", {}, button("Save it", async () => { await save(left); show({ stay: true }); }, { class: "main" }), button("Delete it", async () => { await keep.remove("ride"); show({ stay: true }); })))]
      : []),
    section("Trainer", null, connections(ask)),
    section("What", null, work),
    section(
      "Your limits",
      null,
      h("div.fields", {}, limit("Most watts", "most", "watts", "The trainer never asks for more. On a free ride a hill gets softer when you go over it."), limit("Cadence to aim for", "cadence", "cadence", "Turns of the pedals a minute. The screen says it when you are far from it.")),
      h("p.note", {}, "Leave them empty for no limit. A part with its own cadence uses that one. An FTP test does not use them, as it has to find what you can do."),
    ),
    section("Where", null, cards, h("div.actions", {}, button("Add your own road (GPX)", () => choose.click()), choose, picked?.forget ? button(`Remove ${picked.name}`, async () => { picked.forget(); await keep.put("roads", mine); show({ stay: true }); }) : null)),
    section(
      "You and your bike",
      null,
      h("div.fields", {}, data.weight ? null : number("Your weight, kg", weight, { min: 30, max: 200, step: 0.5 }, (now) => ((kilos = now), set({ weight: now }))), number("Your bike, kg", setup.bike, { min: 4, max: 30, step: 0.5 }, (bike) => set({ bike })), ring),
      h("div.question", {}, h("p", {}, "Gears", h("span.soft.under", {}, "Choose virtual gears if your trainer has one sprocket, such as the Zwift Cog. You change with the arrow keys or on the screen.")), choice("Gears", { own: "On my bike", virtual: "Virtual" }, setup.gears, (gears) => (set({ gears }), (ring.hidden = gears !== "virtual")))),
      h("div.question", {}, h("p", {}, "Hills on the trainer", h("span.soft.under", {}, "Real feels like outside. Softer hills need fewer gears. Your speed stays honest either way.")), choice("Hills", { 1: "Real", 0.75: "75%", 0.5: "50%" }, String(setup.feel), (feel) => set({ feel: Number(feel) }))),
    ),
    section(
      "The day",
      null,
      h("div.question", {}, h("p", {}, "Light"), choice("Light", { morning: "Morning", noon: "Midday", evening: "Evening" }, setup.light, (light) => set({ light }))),
      h("div.question", {}, h("p", {}, "Wind", h("span.soft.under", {}, "Against you on one side of the road, and behind you on the other.")), choice("Wind", { 0: "None", 10: "10 km/h", 25: "25 km/h" }, String(setup.wind), (wind) => set({ wind: Number(wind) }))),
      h("div.question", {}, h("p", {}, "Riding partner", h("span.soft.under", {}, "Stay close behind and you need up to a third less power against the air. Your partner waits for you.")), choice("Partner", { no: "Alone", yes: "Together" }, setup.pace ? "yes" : "no", (yes) => ((pacer.hidden = yes === "no"), set({ pace: yes === "no" ? null : Number(pacer.querySelector("input").value) })))),
      pacer,
    ),
    h("div.actions.ride-start", {}, start, h("p.note", {}, "Stop when something hurts or feels wrong.")),
  ];
}
