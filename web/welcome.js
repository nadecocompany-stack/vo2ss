// The first start: four short steps. Everything can change later in Settings.

import { files, garmin, health, intervals, training } from "./forms.js";
import * as keep from "./keep.js";
import { button, h } from "./ui.js";
import { privacy } from "./settings.js";

const COUNT = 4;

export async function welcome({ ask, sync, importFiles }) {
  const root = h("div");
  const { profile } = await ask("settings");
  let step = 1;
  const finish = async () => {
    await keep.put("known", true);
    location.hash = "#today";
  };
  const go = (to) => {
    step = to;
    draw();
    scrollTo(0, 0);
    document.getElementById("page").focus({ preventScroll: true });
  };
  const page = (title, words, ...inside) =>
    root.replaceChildren(
      h("div.top", {}, h("p.label", {}, `Step ${step} of ${COUNT}`), h("h1", {}, title), words ? h("p.what.soft", {}, words) : null),
      h("div.part", {}, inside),
      h("div.actions", {}, step > 1 ? button("Back", () => go(step - 1)) : null, step === COUNT ? button("Go to Today", finish, { class: "main" }) : null),
    );

  function draw() {
    if (step === 1)
      page(
        "What to train today, and why",
        "VO-2SS reads your own training and sleep, and tells you what to do next.",
        privacy(),
        h("p.soft", {}, "The advice is not medical advice. With pain, illness or doubt, ask a doctor. The app is for adults."),
        onPhone(),
        h("div.actions", {}, button("Start", () => go(2), { class: "main" }), button("I have a copy of my data", async () => { await keep.put("known", true); location.hash = "#settings"; })),
      );
    if (step === 2) page("Your training", null, training(ask, profile, { words: "Next", after: async () => { Object.assign(profile, (await ask("settings")).profile); go(3); } }));
    if (step === 3) page("Three health questions", null, health(ask, profile.safety, { words: "Next", after: (answers) => { profile.safety = answers; go(4); } }));
    if (step === 4) {
      const tools = { ask, sync, importFiles, again: draw };
      page(
        "Your data",
        "Choose one, or skip this and do it later in Settings.",
        [
          ["intervals.icu", "The easiest. Also for MyWhoosh.", intervals(tools)],
          ["Garmin, with your own server", "Takes about 15 minutes to set up.", garmin(tools)],
          ["Strava archive or files", "Once, without a connection.", files(tools)],
        ].map(([title, note, inside]) => h("details", {}, h("summary", {}, title), h("div.inside", {}, h("p.note", {}, note), inside))),
      );
    }
  }
  draw();
  return root;
}

/** On an iPhone the app gets its own room for data once it is on the home screen. So do that first. */
function onPhone() {
  const phone = matchMedia("(pointer: coarse)").matches;
  const installed = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  if (!phone || installed) return null;
  return h("p", {}, "First put this app on your home screen: tap Share, then Add to Home Screen, and open it from there. On an iPhone, the app on your home screen does not see what you fill in here.");
}
