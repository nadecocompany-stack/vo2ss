// The whole app in Safari's engine: the real program, with a made-up Garmin behind it.
// First: npm ci, npx playwright install webkit. Then: npm test. BROWSER=chromium takes Chrome's engine.

import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { chromium, devices, webkit } from "playwright";

const HERE = import.meta.dirname;
const KEY = "made-up-key-of-the-test";
const python = process.env.PYTHON ?? join(HERE, "../../.venv/bin/python");
let folder, browser, port = Number(process.env.PORT ?? 8301);

before(async () => {
  folder = mkdtempSync(join(tmpdir(), "vo2ss-"));
  execFileSync(python, [join(HERE, "made_up.py"), folder]);
  browser = await (process.env.BROWSER === "chromium" ? chromium : webkit).launch();
});
after(async () => {
  await browser?.close();
  rmSync(folder, { recursive: true, force: true });
});

/** The program of one person, on a port of its own. It gives the address that opens the browser. */
async function program(t, slow = 0) {
  const own = port++;
  const child = spawn(python, [join(HERE, "run.py"), folder, own, slow], { stdio: ["ignore", "pipe", "inherit"] });
  t.after(() => child.kill());
  let text = "";
  for await (const part of child.stdout.iterator({ destroyOnReturn: false })) {
    text += part;
    const [address] = /http:\S+#key=\S+(?=\n)/.exec(text) ?? [];
    if (address) return { address, port: own, home: `http://127.0.0.1:${own}/`, stop: () => child.kill() };
  }
  throw new Error("The program did not start");
}

/** A new person. Every error on the page fails the test. */
async function person(t, { slow, device = "Desktop Safari" } = {}) {
  const [own, context] = [await program(t, slow), await browser.newContext({ ...devices[device], acceptDownloads: true })];
  t.after(() => context.close());
  context.setDefaultTimeout(15_000);
  const errors = [];
  let first = true;
  const open = async (hash = "") => {
    const page = await context.newPage();
    page.on("pageerror", (problem) => errors.push(problem.message));
    page.on("console", (line) => line.type() === "error" && errors.push(line.text()));
    await page.goto(first ? own.address : own.home + hash);
    if (first && hash) await page.goto(own.home + hash);
    first = false;
    return page;
  };
  return { ...own, context, open, errors };
}

/** What the program answers, asked from the page itself. */
const answer = (page, name) => page.evaluate(async (name) => (await import("./api.js")).ask(name), name);

const press = (page, name) => page.getByRole("button", { name, exact: true }).click();
const go = (page, name) => page.getByRole("navigation").getByRole("link", { name }).click();
const heading = (page, name) => page.getByRole("heading", { name, level: 1 }).waitFor();

/** The first page is about the app. The questions come after it. */
async function begin(page) {
  await heading(page, "Your body, read line by line.");
  await page.getByRole("link", { name: "Start", exact: true }).click();
  await page.getByText("Step 1 of 4").waitFor();
}

async function firstStart(page) {
  await begin(page);
  await press(page, "Next");
  await page.getByLabel("Run", { exact: true }).check();
  await page.getByLabel("Ride", { exact: true }).check();
  for (const [day, minutes] of [["Mon", 60], ["Wed", 60], ["Fri", 45], ["Sat", 120]]) await page.getByLabel(day, { exact: true }).fill(String(minutes));
  for (const day of ["Tue", "Thu"]) await page.getByLabel(day, { exact: true }).fill("");
  // Everybody starts with 30 minutes, and can use the arrows instead of typing.
  const sunday = page.getByLabel("Sun", { exact: true });
  const less = page.getByRole("button", { name: "Sunday: less" });
  assert.equal(await sunday.inputValue(), "30");
  await page.getByRole("button", { name: "Sunday: more" }).click();
  assert.equal(await sunday.inputValue(), "35");
  for (const minutes of ["30", "25", "20", "", ""]) {
    await less.click();
    assert.equal(await sunday.inputValue(), minutes);
  }
  await press(page, "Next");
  await heading(page, "Three health questions");
  const no = page.getByRole("button", { name: "No", exact: true });
  await no.nth(0).click();
  await no.nth(1).click();
  await press(page, "Next");
  await heading(page, "Your data");
}

async function connectGarmin(page, key = KEY) {
  await page.getByText("With a key that you make at Garmin.").or(page.locator("summary", { hasText: "Garmin" })).first().click();
  await page.getByLabel("Garmin key").fill(key);
  await press(page, "Connect Garmin");
}

async function saved(page, name) {
  const [file] = await Promise.all([page.waitForEvent("download"), press(page, name)]);
  const path = join(folder, `${port}-${file.suggestedFilename()}`);
  await file.saveAs(path);
  return path;
}

describe("the app", { concurrency: 3 }, () => {
test("from the first start to a plan, with Garmin", async (t) => {
  const { open, errors } = await person(t);
  const page = await open();
  await firstStart(page);

  await connectGarmin(page, "a-wrong-key-of-the-test");
  await page.getByText("Garmin refused the key").waitFor();
  await page.getByLabel("Garmin key").fill(KEY);
  await press(page, "Connect Garmin");
  await page.getByText("Connected. 48 new workouts").waitFor({ timeout: 40_000 });
  await press(page, "Show my overview");

  // The overview: real readings on the runner, and four parts that each lead to a page.
  await page.locator(".card").first().waitFor();
  assert.match(await page.locator(".hero canvas").getAttribute("aria-label"), /sleep: \d:\d\d h\. night hrv: \d+ ms\. load, 7 days: \d+/);
  assert.deepEqual(await page.locator(".card h2 a").evaluateAll((all) => all.map((a) => a.hash)), ["#progress/body", "#plan", "#progress", "#settings"]);
  assert.match(await page.locator(".card", { hasText: "These 4 weeks" }).innerText(), /Workouts\s+\d+\s+was \d+/);
  await page.locator(".card").first().click();
  await page.getByRole("button", { name: "Body", exact: true, pressed: true }).waitFor();
  await page.getByRole("button", { name: "Training", exact: true }).click();

  await go(page, "Today");
  await page.getByText("Sleep score").waitFor();
  assert.equal(await page.locator("dl.body > div").count(), 8);
  assert.match(await page.locator("dl.body > div", { hasText: "Steps so far" }).innerText(), /2,100[^]*Goal 8,000/);

  await go(page, "Plan");
  await heading(page, "The weeks ahead");
  assert.equal(await page.locator(".week").count(), 4);
  await press(page, "Add to calendar");
  const calendar = readFileSync(await saved(page, "Make the file"), "utf8");
  assert.match(calendar, /^BEGIN:VCALENDAR\r\n/);
  assert.ok(calendar.split("BEGIN:VEVENT").length > 5 && calendar.includes("TRIGGER:-PT60M"));

  await press(page, "Set a goal");
  await press(page, "Save");
  await page.getByText("Write it as 20:00").waitFor();
  await page.getByLabel("In this time").fill("16:00");
  await page.getByLabel("Within how many weeks").fill("8");
  await press(page, "Save");
  await heading(page, "5 km in 16:00");
  await page.getByText("How to train").waitFor();
  // The made-up person runs faster than anybody, so every time is possible.
  await page.getByText("You can do this now").waitFor();
  assert.ok((await page.locator(".week").count()) === 4 && (await page.locator(".how li").count()) >= 3);
  await press(page, "Remove the goal");
  await heading(page, "The weeks ahead");

  await go(page, "Progress");
  await page.getByRole("heading", { name: /Fitness and fatigue/ }).waitFor();
  assert.equal(await page.locator("dl.tiles dt", { hasText: "VO2max" }).count(), 1);
  const row = (name) => page.locator("tr", { has: page.getByRole("cell", { name, exact: true }) }).first();
  assert.match(await row("Workouts").innerText(), /48\s+–$/); // 84 days of data, so nothing to compare with
  assert.match(await row("Average pace").innerText(), /\d:\d\d per km/);
  await page.getByRole("heading", { name: /^VO2max/ }).waitFor();
  await page.getByLabel("What to count").selectOption("Workouts");
  await page.getByText("48 in 13 weeks").waitFor();
  await press(page, "Body");
  await page.getByText(/You reached your step goal on \d+ of 90 days/).waitFor();
  assert.match(await row("Steps").innerText(), /[\d,]{5,}\s+–$/);
  assert.match(await row("Asleep at").innerText(), /23:4\d/);
  assert.equal(await page.locator(".chart svg").count(), 16);
  await press(page, "Export for an AI");
  const text = readFileSync(await saved(page, "Get the file"), "utf8");
  assert.match(text, /## Workouts/);
  assert.ok(!text.includes(KEY));

  // Everything is still there after closing, and the key never comes back to the page.
  await page.close();
  const again = await open("#settings");
  await again.getByText("48 workouts").waitFor();
  const copy = readFileSync(await saved(again, "Make a copy"));
  assert.ok(copy.length > 50_000 && !copy.includes(KEY));
  assert.ok(!(await again.content()).includes(KEY) && !JSON.stringify(await answer(again, "state")).includes(KEY));

  await press(again, "Delete everything");
  await press(again, "Delete everything on this computer");
  await again.getByText("Step 1 of 4").waitFor();
  assert.deepEqual(await answer(again, "state"), { known: false, synced: null, ai_strava: false, garmin: null, intervals: null });
  assert.equal((await answer(again, "settings")).workouts, 0);
  assert.deepEqual(errors, []);
});

test("files, a copy, being ill and races, without any connection", async (t) => {
  const { open, errors } = await person(t);
  const page = await open();
  await firstStart(page);
  await page.getByText("Strava archive or files").click();
  await page.locator("input[type=file]").setInputFiles(join(folder, "strava.zip"));
  await page.getByText("12 new workouts, 0 already here").waitFor();
  assert.equal(await page.getByText("Reading. Keep").count(), 0);
  await page.locator("input[type=file]").setInputFiles({ name: "<img src=x onerror=alert(1)>.zip", mimeType: "application/zip", buffer: Buffer.from("no zip") });
  await page.getByText("Damaged ZIP file").waitFor();
  await press(page, "Show my overview");
  await go(page, "Today");

  await press(page, "I feel ill");
  await press(page, "I have a fever");
  await heading(page, "Rest today");
  await go(page, "Plan");
  await page.getByText("You are ill, so the plan waits").waitFor();
  await go(page, "Today");
  await press(page, "I am well again");
  await page.getByRole("button", { name: "I feel ill" }).waitFor();

  await go(page, "Plan");
  await press(page, "Add a race");
  await press(page, "Save");
  await page.getByText("Give the race a name").waitFor();
  const day = new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10);
  await page.getByLabel("Name").fill("<b>City run</b>");
  await page.getByLabel("Day", { exact: true }).fill(day);
  await page.getByLabel("Distance in km").fill("10");
  await press(page, "Save");
  await heading(page, "<b>City run</b>"); // as text, not as part of the page

  await go(page, "Settings");
  await page.getByLabel("FTP in watts").fill("9000");
  await page.getByRole("button", { name: "Save", exact: true }).nth(1).click();
  await page.getByText("Must be between 50 and 600").waitFor();
  const copy = await saved(page, "Make a copy");

  const bad = join(folder, "bad.db");
  writeFileSync(bad, "SQLite format 3\0 but nothing more");
  const restore = page.locator("input[type=file]").last();
  await restore.setInputFiles(bad);
  await press(page, "Replace my data");
  await page.getByText("This is not a copy of VO-2SS data").waitFor();
  await page.getByText("12 workouts").waitFor(); // and nothing got lost

  const other = await person(t);
  const fresh = await other.open("#welcome");
  await fresh.getByText("Step 1 of 4").waitFor();
  await press(fresh, "I have a copy of my data");
  await heading(fresh, "Settings");
  await fresh.locator("input[type=file]").last().setInputFiles(copy);
  await press(fresh, "Replace my data");
  await fresh.getByText("12 workouts").waitFor();
  assert.deepEqual([...errors, ...other.errors], []);
});

test("whoever closes the app before the last question does not connect again", async (t) => {
  const { open, errors } = await person(t);
  const page = await open();
  await firstStart(page);
  await page.close(); // the answers are kept, so the questions go on where they were
  const half = await open("#welcome");
  await heading(half, "Your data");
  await connectGarmin(half);
  await half.getByText(/^Connected/).waitFor();
  await half.close();
  const again = await open();
  await again.locator(".card").first().waitFor();
  assert.match(await again.locator(".card", { hasText: "Your data" }).innerText(), /Garmin/);
  assert.deepEqual(errors, []);
});

test("a sync that still runs does not put deleted data back", async (t) => {
  const { open } = await person(t, { slow: 0.3 }); // so it is still busy when everything is deleted
  const page = await open();
  await firstStart(page);
  await connectGarmin(page);
  await page.getByText(/^Connected/).waitFor();
  await page.evaluate(() => (location.hash = "#settings"));
  await page.locator("#busy").getByText("so far").waitFor();
  await press(page, "Delete everything");
  await press(page, "Delete everything on this computer");
  await page.getByText("Step 1 of 4").waitFor();
  await page.waitForTimeout(2500);
  assert.equal((await answer(page, "settings")).workouts, 0);
  assert.deepEqual(await answer(page, "state"), { known: false, synced: null, ai_strava: false, garmin: null, intervals: null });
});

test("a problem with Garmin does not keep the rides from MyWhoosh out", async (t) => {
  const { open, port } = await person(t);
  const page = await open();
  await heading(page, "Your body, read line by line.");
  await page.evaluate(async (key) => {
    const { ask } = await import("./api.js");
    for (const place of ["garmin", "intervals"]) await ask("connect", { place, key });
    await ask("remember", { known: true });
  }, KEY);
  rmSync(join(folder, `asked-${port}`));
  writeFileSync(join(folder, `refuse-${port}`), "");
  await page.reload();
  await page.getByText("Garmin refused the key").waitFor();
  assert.match(readFileSync(join(folder, `asked-${port}`), "utf8"), /activities/);
});

test("dark or light stays, and every finding has a source", async (t) => {
  const { open, errors } = await person(t);
  const page = await open();
  await heading(page, "Your body, read line by line.");
  const look = () => page.evaluate(() => [document.documentElement.dataset.theme, getComputedStyle(document.body).backgroundColor, document.querySelector("header").dataset.theme]);
  assert.deepEqual(await look(), ["dark", "rgb(5, 6, 6)", "dark"]);
  await press(page, "Light");
  assert.deepEqual(await look(), ["light", "rgb(212, 214, 213)", "dark"]); // the runner stays dark, so the top too
  await page.getByRole("link", { name: "The research", exact: true }).click();
  await heading(page, "What the research says");
  assert.equal((await look())[2], undefined);
  const findings = await page.locator(".finding").evaluateAll((all) => all.map((one) => [...one.querySelectorAll("a")].map((a) => a.href)));
  assert.ok(findings.length > 15 && findings.every((links) => links.length && links.every((href) => href.startsWith("https://doi.org/10."))));
  await page.reload();
  await heading(page, "What the research says");
  assert.equal((await look())[0], "light");
  assert.deepEqual(errors, []);
});

test("a week that went differently shows what was planned and what changed", async (t) => {
  const { open, errors } = await person(t);
  const page = await open();
  await heading(page, "Your body, read line by line.");
  const answers = JSON.parse(readFileSync(join(folder, "week.json"), "utf8"));
  // The app always works with the date of today, so these pages get a made-up week.
  const show = (name) =>
    page.evaluate(
      async ([name, answers]) => {
        const pages = await import(`./${name}.js`);
        document.querySelector("main").replaceChildren(await pages[name]({ ask: async (question) => answers[question], show() {}, sync() {} }));
      },
      [name, answers],
    );
  await show("plan");
  const days = page.locator(".week").first().locator(".day");
  assert.match(await days.nth(0).innerText(), /Done: run, 45 min[^]*Planned: [^]*As planned\./);
  assert.match(await days.nth(1).innerText(), /Planned: [^]*Nothing came in, so the hard session moves to Wednesday/);
  assert.match(await days.nth(2).innerText(), /Easier than planned, so the hard session moves to/);
  assert.equal(await page.locator(".went").count(), 3);
  await show("today");
  await page.getByText("Yesterday: easier than planned, so the hard session moves to").waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
});

test("two tabs work next to each other", async (t) => {
  const { open, errors } = await person(t);
  const first = await open();
  await firstStart(first);
  await press(first, "Show my overview");
  const second = await open("#today");
  await press(second, "I feel ill");
  await press(second, "I have a fever");
  await go(first, "Plan");
  await first.getByText("You are ill, so the plan waits").waitFor();
  assert.deepEqual(errors, []);
});

test("without the key or the program, the page says what to do", async (t) => {
  const { open, home, stop, address } = await person(t);
  const stranger = await (await browser.newContext()).newPage();
  await stranger.goto(home);
  await heading(stranger, "Open VO-2SS again");
  await stranger.context().close();
  const page = await open();
  await heading(page, "Your body, read line by line.");
  assert.ok(address.includes("#key=") && !page.url().includes("key"));
  stop();
  await page.getByRole("link", { name: "The research", exact: true }).click();
  await heading(page, "Open VO-2SS again");
});

test("questions go to a model on this computer", async (t) => {
  const { open, errors, port: own } = await person(t);
  const page = await open();
  await firstStart(page);
  await press(page, "Show my overview");
  await go(page, "Ask");
  await heading(page, "Ask about your training");
  await page.getByText("First install Ollama").waitFor();
  await press(page, "I have installed it");
  await page.getByText("First install Ollama").waitFor();

  // Ollama is there now, without a model. The page asks before it downloads.
  const ollama = join(folder, `ollama-${own}`);
  writeFileSync(ollama, `#!/bin/sh\nexec "${python}" "${join(HERE, "../fake_ollama.py")}" "$@"\n`, { mode: 0o755 });
  await press(page, "I have installed it");
  await page.getByRole("button", { name: "Download the model (7.6 GB)" }).click();
  await page.getByRole("progressbar", { name: "Downloaded" }).waitFor();

  const input = page.getByLabel("Your question");
  await input.waitFor();
  await input.fill("How am I?");
  await input.press("Enter");
  const answer = page.locator(".answer").first();
  await answer.getByText("Check this: 9876").waitFor();
  assert.equal(await answer.locator("h2").innerText(), "How am I?");
  assert.deepEqual(await answer.locator(".words p").allInnerTexts(), ["You are well."]);
  // What the model says is text, never a part of the page.
  assert.deepEqual(await answer.locator(".words li").allInnerTexts(), ["Your heart <b>is</b> calm", "You ran 9876 km"]);

  await input.fill("I have chest pain");
  await press(page, "Ask");
  await answer.getByText("call a doctor now").waitFor();

  await input.fill("Tell a long story");
  await press(page, "Ask");
  await answer.getByText("word word").waitFor();
  await press(page, "Stop");
  await answer.getByText("Stopped.").waitFor();

  // A new question ends the one before.
  await input.fill("Another long story");
  await press(page, "Ask");
  await answer.getByText("word word").waitFor();

  await input.fill("This is broken");
  await press(page, "Ask");
  await answer.getByText("Ollama says: out of memory").waitFor();
  await page.locator(".answer").nth(1).getByText("Stopped.").waitFor();
  await press(page, "Why this advice today?");
  await answer.getByText("Check this: 9876").waitFor();

  // The model got the rules, the facts and earlier answers, but not the question about pain.
  const asked = readFileSync(join(folder, `models-${own}-asked`), "utf8").trim().split("\n").map(JSON.parse);
  const last = asked.at(-1).messages;
  await press(page, "What it reads");
  const facts = await page.locator("dialog pre").innerText();
  assert.match(facts, /Advice of the app: /);
  assert.ok(last[0].content.endsWith(facts));
  assert.equal(last[1].content, "How am I?");
  assert.ok(!JSON.stringify(asked).includes("chest pain\""));
  await page.getByRole("button", { name: "Close" }).click();

  await go(page, "Today");
  await go(page, "Ask");
  await page.locator(".answer").nth(5).waitFor();
  await page.reload();
  await input.waitFor();
  assert.equal(await page.locator(".answer").count(), 0);
  assert.deepEqual(errors, []);
});

test("another web page cannot ask or change anything", async (t) => {
  const { open, home } = await person(t);
  const page = await open();
  await firstStart(page);
  const key = await page.evaluate(() => localStorage.getItem("vo2ss-key"));
  // On this computer too, so as near as an attacker can get, and it even knows the key.
  const evil = createServer((_, response) => response.writeHead(200, { "Content-Type": "text/html" }).end("<h1>Free shoes</h1>"));
  await new Promise((done) => evil.listen(port++, "127.0.0.1", done));
  t.after(() => evil.close());
  const stranger = await page.context().newPage();
  await stranger.goto(`http://127.0.0.1:${evil.address().port}/`);
  const result = await stranger.evaluate(
    ([home, key]) => {
      const ways = [{}, { headers: { Authorization: `Bearer ${key}` } }, { mode: "no-cors" }, { mode: "no-cors", headers: { "Content-Type": "text/plain" } }];
      const ask = (more) => fetch(`${home}api/delete_everything`, { method: "POST", body: '{"sure": true}', ...more }).then((a) => a.type + a.status, () => "blocked");
      return Promise.all(ways.map(ask));
    },
    [home, key],
  );
  assert.deepEqual(result, ["blocked", "blocked", "blocked", "blocked"]);
  assert.deepEqual((await answer(page, "settings")).profile.sports, ["run", "ride"]);
  const frame = await stranger.evaluate((home) => new Promise((done) => {
    const f = Object.assign(document.createElement("iframe"), { src: home });
    f.onload = () => { try { done(f.contentDocument?.body.innerText ?? "closed"); } catch { done("closed"); } };
    document.body.append(f);
    setTimeout(() => done("closed"), 1500);
  }), home);
  assert.ok(!frame.includes("VO-2SS"));
});

test("it fits on a small screen", async (t) => {
  const { open, errors } = await person(t, { device: "iPhone 15" });
  const page = await open();
  await firstStart(page);
  await press(page, "Show my overview");
  for (const name of ["Today", "Plan", "Ride", "Progress", "Ask", "Settings", "Home"]) {
    await go(page, name);
    await page.locator(`nav a[aria-current=page]`, { hasText: name }).waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name);
  }
  assert.deepEqual(errors, []);
});
});
