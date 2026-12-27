// Questions about your own numbers, answered by a model on this computer.

import { button, capital, dialog, h, icon, say, section } from "./ui.js";

const IDEAS = ["How is my training going?", "Why this advice today?", "What changed in the last 4 weeks?", "How is my body recovering?"];
const REMEMBER = 3; // earlier questions that go along with a new one

// Kept as long as the page is open, and nowhere else.
const talk = [];
let model;

/** The words of the model go in as text. Lines with a dash become a list. */
function paragraphs(text) {
  const parts = [];
  for (const line of text.split("\n").map((l) => l.replaceAll("**", "").trim()).filter(Boolean)) {
    const [, item] = /^[-•*]\s+(.*)$/.exec(line) ?? [];
    if (!item) parts.push(h("p", {}, line.replace(/^#+\s*/, "")));
    else {
      if (parts.at(-1)?.tagName !== "UL") parts.push(h("ul.list"));
      parts.at(-1).append(h("li", {}, item));
    }
  }
  return parts;
}

function below(entry) {
  if (entry.error) return h("p.wrong", { role: "alert" }, capital(entry.error));
  if (entry.stopped) return h("p.note", {}, "Stopped.");
  if (entry.unknown?.length)
    return h("p.line", {}, icon("careful"), h("span", {}, `Check this: ${entry.unknown.join(", ")} `, h("span.soft", {}, "is not in your numbers. The model worked it out or made it up.")));
  return null;
}

const shown = (entry) => h("article.answer", {}, h("h2", {}, entry.question), entry.text ? h("div.words", {}, paragraphs(entry.text)) : null, below(entry));

export async function questions({ ask, show }) {
  const [ai, connected, settings] = await Promise.all([ask("ai"), ask("state"), ask("settings")]);
  const again = () => show({ stay: true });
  const top = (words) => h("div.top", {}, h("h1", {}, "Ask about your training"), h("p.what.soft", {}, words));
  if (ai.error) return [top(ai.error), h("div.actions", {}, button("Try again", again, { class: "main" }))];
  if (!ai.models.length) return [top("An AI model on your own computer explains your numbers and answers questions. Nothing you ask leaves this computer."), section("Get it ready", null, ai.program ? getModel(ask, ai, again) : getProgram(again))];
  if (!ai.models.includes(model)) [model] = ai.models;

  const root = h("div");
  const answers = h("div.answers", { "aria-live": "polite" });
  const input = h("textarea", { id: "question", rows: 3, maxlength: 1000, placeholder: IDEAS[1] });
  const go = button("Ask", () => send(input.value), { class: "main" });
  const stop = button("Stop", () => entry?.stop(), { hidden: true });
  let entry;

  const draw = () => answers.replaceChildren(...[...talk].reverse().map(shown));

  async function send(question) {
    if (!question.trim()) return input.focus();
    entry?.stop(); // a new question ends the one before
    const before = talk.filter((e) => e.text && !e.error && !e.fixed).slice(-REMEMBER).map(({ question, text }) => ({ question, answer: text }));
    const leave = new AbortController();
    const mine = { question: question.trim(), text: "", stop: () => leave.abort() };
    entry = mine;
    talk.push(mine);
    input.value = "";
    stop.hidden = false;
    draw();
    const thinking = h("p.soft", { role: "status" }, "Reading your numbers. The first answer takes longest.");
    answers.firstChild.append(thinking);
    try {
      await ask("ai_ask", { question: mine.question, before, model }, {
        signal: leave.signal,
        part(part) {
          if (part.text) mine.text += part.text;
          for (const name of ["error", "unknown", "fixed"]) if (part[name]) mine[name] = part[name];
          if (entry === mine) answers.querySelector("article").replaceWith(shown(mine));
        },
      });
    } catch (problem) {
      if (leave.signal.aborted) mine.stopped = true;
      else mine.error = problem.message;
    } finally {
      if (entry === mine) [entry, stop.hidden] = [undefined, true];
      if (!entry) draw();
    }
  }

  input.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    send(input.value);
  });

  const which = ai.models.length > 1
    ? h("select", { "aria-label": "Model", onchange: (e) => (model = e.target.value) }, ai.models.map((name) => h("option", { value: name, selected: name === model }, name)))
    : null;
  const strava = h("input", { type: "checkbox", id: "ai-strava", checked: connected.ai_strava, onchange: (e) => ask("remember", { ai_strava: e.target.checked }) });

  root.append(
    top("A model on your own computer explains your numbers. The advice and the plan still come from the fixed rules."),
    h("div.ask", {}, h("label.label", { for: "question" }, "Your question"), input, h("div.actions", {}, go, stop, which)),
    answers,
    h("div.actions", {}, IDEAS.map((idea) => button(idea, () => send(idea)))),
    h("p.note", {}, "It can make mistakes, so check what matters. It is not a doctor. With chest pain, fainting or trouble breathing, call a doctor now."),
    h("div.actions", {}, button("What it reads", () => reads(ask))),
    settings.strava ? h("div", {}, h("label.check", {}, strava, "It may also read my Strava activities"), h("p.note", {}, "Off at first, because Strava does not want its data used for AI. This is your own archive, and it stays on this computer.")) : "",
    h("p.note", {}, `Your questions are gone when you close this page. Model: ${model}.`),
  );
  draw();
  return root;
}

async function reads(ask) {
  const facts = await ask("facts");
  if (facts.error) return say(facts.error);
  dialog("What it reads", () => [h("p", {}, "This text, with your question, is everything the model gets."), h("pre.facts", { tabindex: 0 }, facts.text)]);
}

function getProgram(again) {
  return [
    h("p", {}, "First install Ollama, the free program that runs the model."),
    h("ol.list", {}, [
      h("li", {}, "Get it from ", h("a", { href: "https://ollama.com/download", target: "_blank", rel: "noreferrer" }, "ollama.com/download"), ", and put it with your apps. With Homebrew: ", h("code", {}, "brew install ollama")),
      h("li", {}, "Come back here. You do not need an account, and you do not have to open it."),
    ]),
    h("div.actions", {}, button("I have installed it", again, { class: "main" })),
  ];
}

function getModel(ask, ai, again) {
  const wrong = h("p.wrong", { role: "alert" });
  const bar = h("progress", { max: 1, value: 0, hidden: true, "aria-label": "Downloaded" });
  const go = button(`Download the model (${ai.size_gb} GB)`, async () => {
    [go.disabled, bar.hidden, wrong.textContent] = [true, false, ""];
    try {
      const last = await ask("ai_model", {}, { part: ({ share }) => share && (bar.value = share) });
      if (last.error) throw new Error(last.error);
      if (bar.isConnected) again();
    } catch (problem) {
      wrong.textContent = capital(problem.message);
      [go.disabled, bar.hidden] = [false, true];
    }
  }, { class: "main" });
  return [
    h("p", {}, `The model is ${ai.model}. It comes from ollama.com, once. Your computer needs about ${ai.memory_gb} GB of memory.`),
    h("p.note", {}, "Keep this page open while it downloads. If it stops halfway, start again: it goes on where it was."),
    h("div.actions", {}, go),
    bar,
    wrong,
  ];
}
