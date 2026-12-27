// The whole app in Safari's engine, at the size of an iPhone, with a made-up Garmin.
// Build first: python web/build.py. Then: npx playwright install webkit, and npm test.
// With BROWSER=chromium it runs in Chrome's engine, for Android.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { chromium, devices, webkit } from "playwright";
import { serveApp, serveGarmin } from "./serve.js";

const HERE = import.meta.dirname;
const [APP, GARMIN] = ["http://localhost:8161", "http://localhost:8162"];
const PASSWORD = "made-up-password-of-the-test";
const python = process.env.PYTHON ?? join(HERE, "../../.venv/bin/python");
let folder, app, garmin, browser;

before(async () => {
  folder = mkdtempSync(join(tmpdir(), "vo2ss-"));
  execFileSync(python, [join(HERE, "made_up.py"), folder]);
  app = await serveApp(join(HERE, "../dist"), 8161);
  garmin = await serveGarmin(folder, 8162, APP, PASSWORD);
  browser = await (process.env.BROWSER === "chromium" ? chromium : webkit).launch();
});
after(async () => {
  await browser?.close();
  app?.server.close();
  garmin?.close();
  rmSync(folder, { recursive: true, force: true });
});

/** A new person on a new phone. Every error on the page fails the test. */
async function phone(device = "iPhone 15") {
  const context = await browser.newContext({ ...devices[device], acceptDownloads: true });
  // The share sheet belongs to the phone, so the test takes the file instead.
  if (device === "iPhone 15")
    await context.addInitScript(() => {
      navigator.canShare = () => true;
      navigator.share = async ({ files: [file] }) => {
        window.shared = { name: file.name, bytes: [...new Uint8Array(await file.arrayBuffer())] };
      };
    });
  context.setDefaultTimeout(15_000);
  const errors = [];
  const open = async (hash = "") => {
    const page = await context.newPage();
    page.on("pageerror", (problem) => errors.push(problem.message));
    page.on("console", (line) => line.type() === "error" && !/401/.test(line.text()) && errors.push(line.text()));
    await page.goto(`${APP}/${hash}`);
    return page;
  };
  return { context, open, errors };
}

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

async function connectGarmin(page, password = PASSWORD, address = GARMIN) {
  await page.getByText("Garmin, with your own server").click();
  await page.getByLabel("Address of your server").fill(address);
  await page.getByLabel("Password of your server").fill(password);
  await press(page, "Connect Garmin");
}

async function shared(page, name) {
  await page.evaluate(() => (window.shared = null));
  await press(page, name);
  const file = await (await page.waitForFunction(() => window.shared)).jsonValue();
  const path = join(folder, file.name);
  writeFileSync(path, Buffer.from(file.bytes));
  return path;
}

describe("the app", { concurrency: 3 }, () => {
test("from the first start to a plan, with Garmin", async () => {
  const { context, open, errors } = await phone();
  const page = await open();
  await firstStart(page);

  await connectGarmin(page, "a-wrong-password-of-the-test");
  await page.getByText("The password is not right").waitFor();
  await page.getByLabel("Password of your server").fill(PASSWORD);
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
  const calendar = readFileSync(await shared(page, "Make the file"), "utf8");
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
  const text = readFileSync(await shared(page, "Get the file"), "utf8");
  assert.match(text, /## Workouts/);
  assert.ok(!text.includes(PASSWORD) && !text.includes("localhost"));

  // Everything is still there after closing, and the key is not in the database.
  await page.close();
  const again = await open("#settings");
  await again.getByText("48 workouts").waitFor();
  const kept = await again.evaluate(async () => {
    const { get } = await import("./keep.js");
    return { db: new TextDecoder("latin1").decode(await get("db")), garmin: await get("garmin") };
  });
  assert.equal(kept.garmin.password, PASSWORD);
  assert.ok(!kept.db.includes(PASSWORD));

  // Delete everything really deletes everything.
  await press(again, "Delete everything");
  await press(again, "Delete everything on this device");
  await again.getByText("Step 1 of 4").waitFor();
  const left = await again.evaluate(async () => {
    const { get } = await import("./keep.js");
    return [await get("db"), await get("garmin"), await get("known")].filter(Boolean).length;
  });
  assert.equal(left, 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test("files, a copy, being ill and races, without any connection", async () => {
  const { context, open, errors } = await phone();
  const page = await open();
  await firstStart(page);
  await page.getByText("Strava archive or files").click();
  await page.locator("input[type=file]").setInputFiles(join(folder, "strava.zip"));
  await page.getByText("12 new workouts, 0 already here").waitFor();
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
  const copy = await shared(page, "Make a copy");

  const bad = join(folder, "bad.db");
  writeFileSync(bad, "SQLite format 3\0 but nothing more");
  const restore = page.locator("input[type=file]").last();
  await restore.setInputFiles(bad);
  await press(page, "Replace my data");
  await page.getByText("This is not a copy of VO-2SS data").waitFor();
  await page.getByText("12 workouts").waitFor(); // and nothing got lost

  const other = await phone();
  const fresh = await other.open("#welcome");
  await fresh.getByText("Step 1 of 4").waitFor();
  await press(fresh, "I have a copy of my data");
  await heading(fresh, "Settings");
  await fresh.locator("input[type=file]").last().setInputFiles(copy);
  await press(fresh, "Replace my data");
  await fresh.getByText("12 workouts").waitFor();
  assert.deepEqual([...errors, ...other.errors], []);
  await other.context.close();
  await context.close();
});

test("whoever closes the app before the last question does not connect again", async () => {
  const { context, open, errors } = await phone();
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
  await context.close();
});

test("a sync that still runs does not put deleted data back", async (test) => {
  const { context, open } = await phone();
  // A slow one, so it is still busy when everything is deleted.
  const slow = await serveGarmin(folder, 8173, APP, PASSWORD, 300);
  test.after(() => (slow.closeAllConnections(), slow.close()));
  // Saving after the deletion is a matter of milliseconds, so look at the order: first stop, then delete.
  await context.addInitScript(() => {
    const note = (what) => sessionStorage.setItem("order", `${sessionStorage.getItem("order") ?? ""}${what} `);
    const [stop, clear] = [Worker.prototype.terminate, IDBObjectStore.prototype.clear];
    Worker.prototype.terminate = function () { note("stop"); return stop.call(this); };
    IDBObjectStore.prototype.clear = function () { note("delete"); return clear.call(this); };
  });
  const page = await open();
  await firstStart(page);
  await connectGarmin(page, PASSWORD, "http://localhost:8173");
  await page.getByText(/^Connected/).waitFor();
  await page.evaluate(() => (location.hash = "#settings"));
  await page.locator("#busy").waitFor(); // still fetching
  await press(page, "Delete everything");
  await press(page, "Delete everything on this device");
  await page.getByText("Step 1 of 4").waitFor();
  await page.waitForTimeout(2500);
  const left = await page.evaluate(async () => {
    const keep = await import("./keep.js");
    return Promise.all(["garmin", "known", "synced"].map(keep.get)).then(async (all) => [...all, (await keep.get("db"))?.length ?? 0]);
  });
  assert.match(await page.evaluate(() => sessionStorage.getItem("order")), /^stop delete/);
  assert.deepEqual(left.slice(0, 3), [undefined, undefined, undefined]);
  assert.ok(left[3] < 100_000, `the database is empty again, not ${left[3]} bytes`);
  await context.close();
});

test("a problem with Garmin does not keep the rides from MyWhoosh out", async () => {
  const { context, open } = await phone();
  const asked = [];
  await context.route("https://intervals.icu/**", (route) => {
    asked.push(route.request().url());
    return route.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" }, body: "[]" });
  });
  const page = await open();
  await heading(page, "Your body, read line by line.");
  await page.evaluate(async (address) => {
    const keep = await import("./keep.js");
    await keep.put("garmin", { address, password: "not-the-right-password", days: 90 });
    await keep.put("intervals", { key: "made-up", everything: false, days: 90 });
  }, GARMIN);
  await page.reload();
  await page.getByText("The password is not right").waitFor();
  assert.ok(asked.some((url) => url.includes("/activities")));
  await context.close();
});

test("dark or light stays, and every finding has a source", async () => {
  const { context, open, errors } = await phone();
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
  await context.close();
});

test("a week that went differently shows what was planned and what changed", async () => {
  const { context, open, errors } = await phone();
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
  await context.close();
});

test("only one tab works at a time, so nothing gets lost", async () => {
  const { context, open, errors } = await phone();
  const first = await open();
  await heading(first, "Your body, read line by line.");
  const second = await open();
  await heading(second, "Your body, read line by line.");
  await first.getByText("Open in another tab").waitFor();
  assert.deepEqual(errors, []);
  await context.close();
});

test("the second start needs nothing from the internet", async (t) => {
  const own = await serveApp(join(HERE, "../dist"), 8163);
  t.after(() => own.server.close());
  const { context } = await phone();
  const open = async () => {
    const page = await context.newPage();
    await page.goto("http://localhost:8163/");
    return page;
  };
  const page = await open();
  await begin(page);
  // Only then is every file kept. waitForFunction does not wait for a promise, so it was sometimes too early.
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.close();
  own.asked.length = 0;
  const again = await open();
  await begin(again);
  assert.deepEqual(own.asked.filter((path) => !["/version.json", "/sw.js"].includes(path)), []);
  await context.close();
});

test("on a computer the files are downloads", async () => {
  const { context, open, errors } = await phone("Desktop Safari");
  const page = await open();
  await begin(page);
  await press(page, "I have a copy of my data");
  const [file] = await Promise.all([page.waitForEvent("download"), press(page, "Make a copy")]);
  assert.match(file.suggestedFilename(), /^vo2ss-\d{4}-\d{2}-\d{2}\.db$/);
  assert.deepEqual(errors, []);
  await context.close();
});
});
