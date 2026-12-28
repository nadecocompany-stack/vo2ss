// What to do today, and why.

import { SPORTS, button, capital, choice, dialog, evidence, h, hours, icon, longDay, s, section } from "./ui.js";
import { workout } from "./workout.js";

const BODY = {
  sleep_score: ["Sleep score", "", Math.round],
  sleep_h: ["Sleep", "h", hours],
  hrv: ["Night HRV", "ms", Math.round],
  resting_hr: ["Resting heart rate", "bpm", Math.round],
  average_hr: ["Average heart rate", "bpm", Math.round],
  highest_hr: ["Highest heart rate", "bpm", Math.round],
  body_battery: ["Highest Body Battery", "", Math.round],
  steps: ["Steps", "", (v) => Math.round(v).toLocaleString("en-GB")],
};

/** One value next to what is usual for this person. */
function measure([name, unit, show], found, day) {
  const { value, usual_from: low, usual_to: high } = found;
  let mark = null;
  if (low !== undefined) {
    const spare = Math.max((high - low) * 0.55, 1e-6);
    const X = (v) => Math.max(1, Math.min(99, ((v - low + spare) / (high - low + 2 * spare)) * 100));
    const line = (d, colour) => s("path", { d, stroke: `var(${colour})`, "vector-effect": "non-scaling-stroke" });
    mark = s(
      "svg",
      { viewBox: "0 0 100 14", preserveAspectRatio: "none", "aria-hidden": "true" },
      line("M0 7H100", "--vo-line"),
      line(`M${X(low)} 2V12M${X(high)} 2V12M${X(low)} 7H${X(high)}`, "--vo-line-2"),
      s("path", { d: `M${X(value)} 7h.01`, stroke: "var(--vo-ink)", "stroke-width": 7, "stroke-linecap": "square", "vector-effect": "non-scaling-stroke" }),
    );
  }
  const when = found.day === day ? "" : `, ${new Date(`${found.day}T12:00`).toLocaleDateString("en-GB", { weekday: "short" })}`;
  return h(
    "div",
    {},
    h("dt", {}, (found.day === day && name === "Steps" ? "Steps so far" : name) + when),
    h("dd", {}, h("b", {}, String(show(value)), h("small", {}, unit)), mark, h("span", {}, low === undefined ? "Usual range after 3 weeks" : `${show(low)} to ${show(high)}`), found.goal ? h("span", {}, `Goal ${show(found.goal)}`) : null),
  );
}

/** One line about recovery. The full numbers are below. */
export function recovery({ hrv_ms: hrv, resting_hr: pulse, sleep_h: sleep }, state) {
  if (state !== "well") return ["careful", "With a fever, chest pain or trouble breathing, call a doctor.", ""];
  const low = [];
  if (hrv.status === "low") low.push("your HRV is lower than normal");
  if (pulse.status === "high") low.push("your resting heart rate is higher than normal");
  if (sleep.status === "low") low.push("you slept less than normal");
  if (low.length) return ["heart", "Take it a bit easier. ", `This week ${low.join(" and ")}.`];
  const known = [hrv.status !== "too little data" && "HRV", pulse.status !== "too little data" && "resting heart rate"].filter(Boolean);
  if (known.length) return ["heart", "Your recovery looks normal. ", `Your ${known.join(" and ")} ${known.length > 1 ? "are" : "is"} normal for you this week.`];
  if (hrv.days || pulse.days || sleep.days) return ["heart", "Your recovery is not known yet. ", "The app first has to learn what is normal for you, in about 4 weeks."];
  return ["heart", "No sleep or heart data yet. ", "Connect your watch in Settings to see how recovered you are."];
}

const zones = (work) => {
  const all = Object.entries(work.zones ?? {}).filter(([, seconds]) => seconds >= 60);
  return all.map(([name, seconds]) => `${Math.round(seconds / 60)} min ${name}`).join(", ");
};

export async function today({ ask, show, sync }) {
  const state = { level: "planned", sport: null, minutes: null };
  const root = h("div");
  let data = await ask("today");
  if (data.error) throw new Error(data.error);

  async function change(next) {
    Object.assign(state, next);
    const args = Object.fromEntries(Object.entries({ sport: state.sport, minutes: state.minutes }).filter(([, v]) => v !== null));
    const answer = await ask("today", args);
    if (!answer.error) data = answer;
    draw();
  }

  function feel() {
    dialog("How are you?", (close) => {
      const go = async (args) => {
        close();
        await ask("feel", args);
        show({ stay: true });
      };
      return [
        h("p", {}, "Rest comes first. The plan waits, and builds up again slowly when you are well."),
        h(
          "div.actions",
          {},
          button("I have a cold", () => go({ state: "ill" })),
          button("I have a fever", () => go({ state: "ill", fever: true })),
          button("I am injured", () => go({ state: "injured" })),
        ),
        h("p.note", {}, "Fever also means chest symptoms or aching all over. With chest pain, fainting or trouble breathing, call a doctor now."),
      ];
    });
  }

  let timer;
  function time(now) {
    const out = h("output", {}, `${now} min`);
    const slider = h("input", { type: "range", min: 20, max: 180, step: 5, value: now, id: "minutes" });
    slider.addEventListener("input", () => {
      out.textContent = `${slider.value} min`;
      clearTimeout(timer);
      timer = setTimeout(() => change({ minutes: Number(slider.value), level: "planned" }).then(() => document.getElementById("minutes")?.focus()), 250);
    });
    return h("div.time", {}, h("div", {}, h("label", { for: "minutes" }, "Time today"), out), slider);
  }

  let open = false;
  function draw() {
    const { advice, done } = data;
    const session = (state.level !== "planned" && advice[state.level]) || advice.session;
    const well = data.state === "well";
    const rest = session.kind === "rest" || !session.steps.length;
    const work = session.steps.find((step) => step.name === "work") ?? session.steps[0];
    const what = rest ? "" : session.sport === "strength" ? capital(work.effort) : `${work.name === "work" ? "The work: " : ""}${work.effort}`;
    const [sign, first, more] = recovery(data.recovery, data.state);
    const why = state.level === "planned" ? advice.reasons : [{ text: `You chose something ${state.level}. The plan moves on from what you really do`, evidence: { grade: "judgement", text: "Your own choice" } }];

    root.replaceChildren(
      h(
        "div.top",
        { "aria-live": "polite" },
        h("p.label", {}, longDay(advice.day)),
        h("h1", {}, well ? session.title : "Rest today"),
        h("p.what.soft", {}, well ? capital(what) || advice.reasons[0]?.text : "No training until you are well. After that you start again with easy days."),
      ),
      h("p.line", {}, icon(sign), h("span", {}, first, h("span.soft", {}, more))),
      done.length ? h("p.line", {}, icon("trend"), h("span", {}, "Done today: ", h("span.soft", {}, done.map((w) => `${SPORTS[w.sport] ?? w.sport}, ${w.minutes} min${zones(w) ? ` (${zones(w)})` : ""}`).join("; ")))) : "",
      ...data.changed.map((d) => h("p.line", {}, icon("why"), h("span", {}, `${d.day === advice.day ? "Today" : "Yesterday"}: `, h("span.soft", {}, `${d.text[0].toLowerCase()}${d.text.slice(1)}`)))),
      ...(!data.ready ? [h("div.actions", {}, h("a.btn.main", { href: "#settings" }, "Tell your sports and time"), h("p.note", {}, "Then you get a real plan. This advice is general."))] : []),
      ...(rest || !well ? [] : [workout(session)]),
      ...(well ? advice.also.map((s) => h("p.also", {}, `Also today: ${s.title.toLowerCase()}. `, h("span.soft", {}, capital(s.steps[0]?.effort ?? "")))) : []),
      h(
        "div.actions",
        {},
        well && (advice.easier || advice.harder)
          ? (() => {
              const group = choice("How hard", { easier: "Easier", planned: "Planned", harder: "Harder" }, state.level, (level) => ((state.level = level), draw()));
              for (const b of group.children) if (b.dataset.v !== "planned" && !advice[b.dataset.v]) b.disabled = true;
              return group;
            })()
          : null,
        well && data.sports.length > 1
          ? h(
              "select",
              { "aria-label": "Sport", class: "sport", onchange: (e) => change({ sport: e.target.value || null, level: "planned" }), value: "" },
              h("option", { value: "" }, "Sport from the plan"),
              data.sports.map((sport) => h("option", { value: sport, selected: sport === state.sport }, SPORTS[sport])),
            )
          : null,
        well && !rest && session.sport === "ride" ? h("a.btn", { href: "#ride" }, "Ride indoors") : null,
        well && !rest ? button("Other time", () => ((open = !open), draw()), { "aria-expanded": String(open) }) : null,
        button(well ? "I feel ill" : "I am well again", well ? feel : async () => (await ask("feel", { state: "well" }), show({ stay: true }))),
      ),
      ...(open && well && !rest ? [time(state.minutes ?? Math.max(20, session.minutes))] : []),
      ...(well && !advice.harder && advice.no_harder ? [h("p.line.soft", {}, `Not harder today: ${advice.no_harder}`)] : []),
      h("details", { open: rest && well }, h("summary", {}, icon("why"), "Why this"), h("ul.why", {}, why.map((reason) => h("li", {}, h("span", {}, reason.text), evidence(reason.evidence))), advice.notes.map((note) => h("li", {}, h("span.soft", {}, note))))),
      section(
        "Your body",
        Object.keys(data.body).length ? "Below: your usual range" : null,
        Object.keys(data.body).length
          ? h("dl.body", {}, Object.entries(BODY).filter(([name]) => data.body[name]).map(([name, words]) => measure(words, data.body[name], advice.day)))
          : h("p.soft", {}, "Sleep, HRV and heart rate appear here once your watch is connected."),
        h("div.actions", {}, button("Fetch new data", async () => { const answer = await sync(); if (answer === null) location.hash = "#settings"; else show({ stay: true }); })),
      ),
      h("p.note", {}, "Training advice from fixed rules, not medical advice. Stop when something hurts or feels wrong. ", h("a", { href: "#research" }, "The research behind it")),
    );
  }
  draw();
  return root;
}
