// What the research found, and what the app does with it. docs/RESEARCH.md has more, and how well each source was read.
// Every study here was looked up again in PubMed on 27 December 2026.

import { evidence, h, section } from "./ui.js";

const doi = (id) => `https://doi.org/${id}`;
const S = {
  ftp: ["Critical power and the 20-minute test, 2021", doi("10.3389/fphys.2020.613151")],
  speed: ["Critical speed from training data, 2020", doi("10.1249/MSS.0000000000002412")],
  hills: ["Energy cost of running on slopes, 2002", doi("10.1152/japplphysiol.01177.2001")],
  hr: ["Maximum heart rate and age, 2001", doi("10.1016/s0735-1097(00)01054-8")],
  vo2: ["VO2max from a 5-minute test, 2022", doi("10.1123/ijspp.2020-0923")],
  model: ["Modeling human performance in running, 1990", doi("10.1152/jappl.1990.69.3.1171")],
  hrv: ["Training by HRV, meta-analysis, 2021", doi("10.3390/ijerph181910299")],
  mix: ["Easy and hard training, meta-analysis, 2025", doi("10.1007/s40279-024-02149-3")],
  spike: ["How much running is too much?, 2025", doi("10.1136/bjsports-2024-109380")],
  sleep: ["Sleep loss and performance, meta-analysis, 2022", doi("10.1007/s40279-022-01706-y")],
  ill: ["Back to sport after an infection, 2026", doi("10.1136/bjsports-2025-111446")],
  taper: ["Easing off before a race, meta-analysis, 2023", doi("10.1371/journal.pone.0282838")],
  ride: ["Heavy strength training for cyclists, meta-analysis, 2025", doi("10.1007/s00421-025-05883-2")],
  run: ["Strength training for runners, meta-analysis, 2024", doi("10.1007/s40279-024-02018-z")],
  gain: ["Two ways to set training paces, 2023", doi("10.1519/JSC.0000000000004452")],
  races: ["Race times of 2,303 runners, 2016", doi("10.1186/s13102-016-0052-y")],
  coffee: ["Caffeine and sleep, meta-analysis, 2023", doi("10.1016/j.smrv.2023.101764")],
  evening: ["Evening exercise and sleep, 2025", doi("10.1038/s41467-025-58271-x")],
  longer: ["Better sleep for athletes, review, 2023", doi("10.1186/s40798-023-00599-z")],
  sigh: ["Five minutes of breathing a day, 2023", doi("10.1016/j.xcrm.2022.100895")],
  stretch: ["Stretching, agreement of 20 experts, 2025", doi("10.1016/j.jshs.2025.101067")],
};

/** [name, how strong, what was found, what the app does with it, sources] */
export const FINDINGS = {
  "Your numbers": [
    ["FTP", "moderate", "In 17 trained cyclists, 95% of the best 20 minutes was close to critical power on average. For one person it was up to 19 watts too high or 33 too low.", "Your FTP is 95% of your best 20 minutes in 90 days, shown with its date. What you enter yourself always wins.", ["ftp"]],
    ["Run threshold", "moderate", "In more than 25,000 runners, the best times over 400, 800 and 5,000 metres together predicted a marathon best, with an error of about 8%.", "Your threshold pace comes from those three distances. Without a hard 5 km the app says that it is a guess.", ["speed"]],
    ["Pace on hills", "weak", "On a treadmill, 10 runners showed how much more energy each slope costs, up to 45% steep.", "Your pace is corrected for hills before the app works out load and threshold.", ["hills"]],
    ["Highest heart rate", "strong", "351 studies with 18,712 people: 208 minus 0.7 times your age is right on average. One person can still be far off.", "The app uses the highest value it measured, and your age only if that gives more.", ["hr"]],
    ["VO2max", "weak", "In 46 road cyclists, power over 5 minutes predicted VO2max quite well.", "You see the value of your watch. Without one, the app estimates it from your best 5 minutes of riding or your best 5 km run.", ["vo2"]],
    ["Fitness and fatigue", "weak", "A model from 1990: each workout gives fitness and fatigue, and both fade again.", "Fitness is your average load over 42 days, fatigue over 7 days. Those days are common practice, not a finding.", ["model"]],
  ],
  "What you do today": [
    ["Recovery", "moderate", "Training by HRV did as well as a fixed plan, or slightly better.", "If your HRV of 7 days drops below what is normal for you, the day gets easier. The app needs about 4 weeks to learn your normal.", ["hrv"]],
    ["Easy and hard", "moderate", "13 studies with 348 athletes: no mix of easy and hard was best for everybody. What athletes share is that most of it is easy.", "At least 70% of your time stays easy. If it was less, today becomes easy too. The 70% is our choice.", ["mix"]],
    ["Longest run", "moderate", "5,205 runners: a run over 10% longer than the longest of 30 days came with 52 to 128% more overuse injuries.", "No run goes more than 10% over your longest run in 30 days.", ["spike"]],
    ["A short night", "moderate", "69 publications: about 8% worse on average after 6 hours of sleep or less, with large differences.", "After a very short night the session stays, but a quarter shorter. The quarter is our choice.", ["sleep"]],
    ["After being ill", "moderate", "114 infections in athletes: half of them needed more than a week before full training, and amateurs longer.", "You start again with 3 to 14 easy days. The longer you were ill, the more. The number is our choice.", ["ill"]],
  ],
  "Your plan and your goal": [
    ["Before a race", "strong", "14 studies: 41 to 60% less training for up to 3 weeks worked, with the same hard sessions and as many days.", "The plan gets shorter in the last 7 to 14 days, and keeps the hard work in it.", ["taper"]],
    ["Strength", "moderate", "Heavy strength training made runners and cyclists faster, without a higher VO2max. The proof is not very strong yet.", "If you choose strength, you get two short sessions a week. The app does not promise fewer injuries.", ["run", "ride"]],
    ["A goal with a time", "judgement", "In 5 weeks, 22 men ran 5 km about 5 to 7% faster. Other small studies found less, or nothing.", "Up to 3% faster in 6 weeks is called realistic, up to 5% ambitious. Those limits are ours.", ["gain"]],
    ["From one race to another", "moderate", "2,303 runners: one race predicts another well up to a half marathon. Half of them needed at least 10 minutes more for a marathon.", "Your best hard run says where you stand. For a marathon the app warns that it often takes longer.", ["races"]],
  ],
  "What the app leaves out": [
    ["The 10% per week rule", "moderate", "In the same 5,205 runners, more distance from week to week had no link with injuries.", "The app never says that a week raises your risk of an injury. It looks at one long run instead.", ["spike"]],
  ],
  "Not in the app yet": [
    ["Coffee", "strong", "24 studies: 45 minutes less sleep. A normal coffee needs almost 9 hours before bed.", "Comes with the sleep advice.", ["coffee"]],
    ["Training late", "moderate", "14,689 people: training that ended 4 hours or more before sleep changed nothing.", "Comes with the sleep advice.", ["evening"]],
    ["Longer sleep", "moderate", "25 studies with athletes: longer nights and naps helped the most.", "Comes with the sleep advice.", ["longer"]],
    ["Breathing", "moderate", "Five minutes a day with long breaths out gave a better mood than meditation, after a month.", "Comes as a short exercise.", ["sigh"]],
    ["Stretching", "moderate", "20 experts agree: you get more supple, but it does not prevent every injury or speed up recovery.", "Comes as short routines, without that promise.", ["stretch"]],
  ],
};

export const COUNTS = {
  findings: Object.values(FINDINGS).flat().length,
  sources: Object.keys(S).length,
};

const GRADES = {
  strong: "Many studies say the same",
  moderate: "Some good studies, or one very large one",
  weak: "Small or mixed studies",
  judgement: "Our own choice, close to what coaches do",
};

const OURS = [
  "How many hard days you get in a week: 1, 2 or 3, by your level",
  "Up to about 10% more training per week, and an easier week after three",
  "The exact workouts. No interval format was clearly better than the others",
  "How many days you start easy after an illness or a break",
];

const row = ([name, grade, found, does, sources]) =>
  h(
    "article.finding",
    {},
    h("div", {}, h("h3", {}, name), evidence({ grade, text: GRADES[grade] })),
    h("div", {}, h("p.label", {}, "Found"), h("p.soft", {}, found), h("p.sources", {}, sources.map((key) => h("a", { href: S[key][1], target: "_blank", rel: "noreferrer" }, S[key][0])))),
    h("div", {}, h("p.label", {}, "In the app"), h("p", {}, does)),
  );

export async function research() {
  return [
    h("div.top", {}, h("p.label", {}, `${COUNTS.sources} studies`), h("h1", {}, "What the research says"), h("p.what.soft", {}, "Nothing in the app comes out of the blue. Here you see what was found, what the app does with it, and how sure that is.")),
    section("How sure is it", null, h("ul.grades", {}, Object.entries(GRADES).map(([grade, text]) => h("li", {}, evidence({ grade, text }), h("span.soft", {}, text))))),
    ...Object.entries(FINDINGS).map(([title, rows]) => section(title, null, h("div.findings", {}, rows.map(row)))),
    section("What is only our judgement", null, h("p.soft", {}, "For these we found no good proof, so we chose what most coaches do."), h("ul.list", {}, OURS.map((text) => h("li", {}, text)))),
    h("p.note", {}, "Most of these studies we read as a summary, not in full. They tell what works on average, and you are one person. This is not medical advice. ", h("a", { href: "https://github.com/nadecocompany-stack/VO-2SS/blob/main/docs/RESEARCH.md", target: "_blank", rel: "noreferrer" }, "All our notes")),
  ];
}
