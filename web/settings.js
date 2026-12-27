// Who you are, where your data comes from, and what happens with it.

import { files, garmin, health, intervals, person, training } from "./forms.js";
import * as keep from "./keep.js";
import { button, count, dialog, fullDay, giveFile, h, isoDay, say, section } from "./ui.js";

const open = (title, state, ...inside) => h("details", {}, h("summary", {}, title, h("span.soft", {}, state)), h("div.inside", {}, inside));

export function privacy() {
  return h(
    "ul.list.privacy",
    {},
    [
      "Your training, sleep and health data stay in this browser, on this device. There is no account, and the makers of VO-2SS cannot see anything.",
      "Your data only comes in from the places you connect. The app sends nothing about you to anyone.",
      "Your own Garmin server runs at Cloudflare. It passes your data on, and does not keep it.",
      "Your passwords and keys are kept in this browser too. Someone who can unlock this device and open this app can see your data.",
      "The website sees your internet address when it sends you the app, as every website does.",
    ].map((text) => h("li", {}, text)),
  );
}

function wipe(quit) {
  dialog("Delete everything", () => {
    const go = button("Delete everything on this device", async () => {
      go.disabled = true;
      quit(); // or a sync that still runs puts the data back
      await keep.clear();
      location.hash = "#welcome";
      location.reload();
    });
    return [
      h("p", {}, "This removes your workouts, health data, answers, passwords and keys from this browser. It cannot be undone. Make a copy first if you want to keep it."),
      h("p", {}, "Nothing changes at Garmin, Strava or intervals.icu. To close those too:"),
      h("ul.list", {}, [
        "Garmin: remove the key on connect.garmin.com, under your personal API settings. Then delete your server in Cloudflare.",
        "intervals.icu: make a new API key in its settings, so the old one stops working.",
      ].map((text) => h("li", {}, text))),
      h("div.actions", {}, go),
    ];
  });
}

async function storage() {
  // Asks the browser not to clear the data when it needs room.
  const safe = (await navigator.storage?.persisted?.()) || (await navigator.storage?.persist?.());
  return safe ? "Your browser promised to keep it." : "Your browser may clear it when you do not open the app for a while. Put the app on your home screen, and make a copy now and then.";
}

export async function settings({ ask, show, sync, importFiles, quit }) {
  const [data, garminKnown, intervalsKnown, room, version] = await Promise.all([ask("settings"), keep.get("garmin"), keep.get("intervals"), storage(), fetch("version.json").then((a) => a.json()).catch(() => ({}))]);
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
          if (!answer.error) await keep.put("known", true);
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
        open("Garmin", garminKnown ? "Connected" : "", garmin(tools, garminKnown)),
        open("intervals.icu and MyWhoosh", intervalsKnown ? "Connected" : "", intervals(tools, intervalsKnown)),
        open("Strava archive and files", "", files(tools)),
      ),
    ),
    section(
      "Privacy",
      null,
      privacy(),
      h("p.note", {}, `Your data is in this browser only. ${room}`),
      h("div.actions", {}, button("Make a copy", async () => { const { bytes } = await ask("backup"); await giveFile(`vo2ss-${isoDay()}.db`, bytes, "application/octet-stream"); }), button("Put a copy back", () => restore.click()), restore, button("Delete everything", () => wipe(quit))),
    ),
    section(
      "About VO-2SS",
      version.version ? `Version ${version.version}` : null,
      h("p.soft", {}, "The advice comes from fixed rules, based on sports science. It is not medical advice, and it does not know everything about you. With pain, illness or doubt, ask a doctor."),
      h("div.actions", {}, h("a.btn", { href: "#research" }, "The research behind it")),
      h("p.note", {}, "Free and open source, under the MIT licence. ", h("a", { href: "https://github.com/nadecocompany-stack/VO-2SS", target: "_blank", rel: "noreferrer" }, "The code"), ", and ", h("a", { href: "licences.txt" }, "the licences"), ". Not made by or connected with Garmin, Strava, MyWhoosh or intervals.icu."),
    ),
  ];
}
