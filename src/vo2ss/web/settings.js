// Who you are, where your data comes from, and what happens with it.

import * as keep from "./keep.js";
import { files, garmin, health, intervals, person, training } from "./forms.js";
import { button, count, dialog, fullDay, giveFile, h, isoDay, say, section } from "./ui.js";

const open = (title, state, ...inside) => h("details", {}, h("summary", {}, title, h("span.soft", {}, state)), h("div.inside", {}, inside));

export function privacy() {
  return h(
    "ul.list.privacy",
    {},
    [
      "Your training, sleep and health data stay on this computer, in a folder that only your own account can open. The makers of VO-2SS cannot see anything.",
      "The app only contacts the places you connect: Garmin and intervals.icu. It sends them your key, and nothing about you to anyone else.",
      "The AI model on the page Ask runs on this computer. Only the first time, the app gets it from ollama.com.",
      "Your keys are in the same folder. Someone who can use your account on this computer can see your data, so lock it when you walk away.",
      "Only this computer can open these pages. Other devices and other websites cannot.",
    ].map((text) => h("li", {}, text)),
  );
}

function wipe(ask) {
  dialog("Delete everything", () => {
    const go = button("Delete everything on this computer", async () => {
      go.disabled = true;
      await ask("delete_everything", { sure: true });
      await keep.clear(); // roads and a ride that was not saved yet
      location.hash = "#welcome";
      location.reload();
    });
    return [
      h("p", {}, "This removes your workouts, health data, answers and keys from this computer. It cannot be undone. Make a copy first if you want to keep your data."),
      h("p", {}, "Nothing changes at Garmin, Strava or intervals.icu. To close those too:"),
      h("ul.list", {}, [
        "Garmin: remove the key on connect.garmin.com, under your personal API settings.",
        "intervals.icu: make a new API key in its settings, so the old one stops working.",
      ].map((text) => h("li", {}, text))),
      h("p.note", {}, "The AI model stays, as other programs may use it too. It holds nothing about you."),
      h("div.actions", {}, go),
    ];
  });
}

export async function settings({ ask, show, sync, importFiles }) {
  const [data, connected, version] = await Promise.all([ask("settings"), ask("state"), ask("version")]);
  if (data.error) throw new Error(data.error);
  const again = () => show({ stay: true });
  const tools = { ask, sync, importFiles, again };
  const { profile, found } = data;

  const restore = h("input", { type: "file", hidden: true });
  restore.addEventListener("change", () => {
    const [file] = restore.files;
    restore.value = "";
    if (file)
      dialog("Put a copy back", (close) => [
        h("p", {}, `This replaces everything in the app with what is in ${file.name}.`),
        h("div.actions", {}, button("Replace my data", async () => {
          const answer = await ask("restore", { file });
          close();
          say(answer.error ?? "Your copy is back");
          if (!answer.error) await ask("remember", { known: true });
          again();
        }, { class: "main" })),
      ]);
  });

  return [
    h("div.top", {}, h("h1", {}, "Settings"), h("p.what.soft", {}, data.workouts ? `${count(data.workouts, "workout")}, from ${fullDay(data.first)} to ${fullDay(data.last)}, and ${count(data.nights, "night")} of sleep.` : "Start with your sports and your data. The rest can wait.")),
    section("Your training", null, training(ask, profile)),
    section("About you", null, person(ask, profile, found)),
    section("Three health questions", profile.safety ? "Answered" : "Not answered yet", health(ask, profile.safety)),
    section(
      "Your data",
      null,
      h(
        "div",
        {},
        open("Garmin", connected.garmin ? "Connected" : "", garmin(tools, connected.garmin)),
        open("intervals.icu and MyWhoosh", connected.intervals ? "Connected" : "", intervals(tools, connected.intervals)),
        open("Strava archive and files", "", files(tools)),
      ),
    ),
    section(
      "Privacy",
      null,
      privacy(),
      h("p.note", {}, "Make a copy now and then, for when this computer breaks. It holds your data, but not your keys."),
      h("div.actions", {}, button("Make a copy", async () => { const { bytes } = await ask("backup"); await giveFile(`vo2ss-${isoDay()}.db`, bytes, "application/octet-stream"); }), button("Put a copy back", () => restore.click()), restore, button("Delete everything", () => wipe(ask))),
    ),
    section(
      "About VO-2SS",
      version.version ? `Version ${version.version}` : null,
      h("p.soft", {}, "The advice comes from fixed rules, based on sports science. It is not medical advice, and it does not know everything about you. With pain, illness or doubt, ask a doctor."),
      h("div.actions", {}, h("a.btn", { href: "#research" }, "The research behind it")),
      h("p.note", {}, "Free and open source, under the MIT licence. ", h("a", { href: "https://github.com/nadecocompany-stack/vo2ss", target: "_blank", rel: "noreferrer" }, "The code"), ", with ", h("a", { href: "licences.txt" }, "the licences of others"), ". Not made by or connected with Garmin, Strava, MyWhoosh or intervals.icu."),
    ),
  ];
}
