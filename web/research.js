// What the research found, and what the app does with it. docs/research has the notes per claim: the numbers, where
// they stand in the paper, and the studies that say something else. Checked on 27 December 2026.

import { evidence, h, section } from "./ui.js";

const FULL = "read in full";
const PART = "partly read";
const SUMMARY = "summary only"; // no free copy that we could open

const doi = (id) => `https://doi.org/${id}`;
const S = {
  ftp: ["Critical power and the 20-minute test, 2021", doi("10.3389/fphys.2020.613151"), FULL],
  ftpTime: ["How long riders hold FTP, 2022", doi("10.1016/j.jsams.2022.06.007"), FULL],
  speed: ["Critical speed from training data, 2020", doi("10.1249/MSS.0000000000002412"), FULL],
  speedCheck: ["Critical speed against the lactate threshold, 2021", doi("10.1007/s00421-021-04780-8"), FULL],
  easyPace: ["Where easy running ends, review, 2024", doi("10.1123/ijspp.2024-0101"), FULL],
  thresholds: ["Thresholds of 165 runners, 2025", doi("10.1007/s00421-025-05748-8"), FULL],
  hills: ["Energy cost of running on slopes, 2002", doi("10.1152/japplphysiol.01177.2001"), FULL],
  hillsCheck: ["Slopes with 29 recreational runners, 2021", doi("10.3389/fphys.2021.697315"), FULL],
  hr: ["Maximum heart rate and age, 2001", doi("10.1016/s0735-1097(00)01054-8"), FULL],
  hrCheck: ["Heart rate formulas in 762 adults, 2013", doi("10.1002/ajhb.22431"), FULL],
  vo2: ["VO2max from a 5-minute test, 2022", doi("10.1123/ijspp.2020-0923"), SUMMARY],
  vo2Check: ["The same test in 49 other riders, 2024", doi("10.1123/ijspp.2023-0330"), SUMMARY],
  watch: ["VO2max from watches, meta-analysis, 2022", doi("10.1007/s40279-021-01639-y"), FULL],
  model: ["Modeling human performance in running, 1990", doi("10.1152/jappl.1990.69.3.1171"), SUMMARY],
  modelCheck: ["The model tested on elite swimmers, 2006", doi("10.1080/02640410500244697"), FULL],
  modelNew: ["Does fatigue improve the model?, 2025", doi("10.1038/s41598-025-88153-7"), FULL],
  hrv: ["Training by HRV, meta-analysis, 2021", doi("10.3390/ijerph181910299"), FULL],
  hrvNight: ["HRV of watches and rings at night, 2025", doi("10.14814/phy2.70527"), PART],
  mix: ["Easy and hard training, meta-analysis, 2025", doi("10.1007/s40279-024-02149-3"), SUMMARY],
  mixRuns: ["Two mixes in recreational runners, 2019", doi("10.3389/fspor.2019.00070"), FULL],
  mixHard: ["Four mixes in trained athletes, 2014", doi("10.3389/fphys.2014.00033"), FULL],
  spike: ["How much running is too much?, 2025", doi("10.1136/bjsports-2024-109380"), FULL],
  spikeAgainst: ["Runners before a half or full marathon, 2020", doi("10.1111/sms.13725"), PART],
  weekly: ["The 10% rule in 532 new runners, 2008", doi("10.1177/0363546507307505"), SUMMARY],
  sleep: ["Sleep loss and performance, meta-analysis, 2022", doi("10.1007/s40279-022-01706-y"), FULL],
  ill: ["Back to sport after an infection, 2026", doi("10.1136/bjsports-2025-111446"), SUMMARY],
  covid: ["Back to sport after COVID-19, 2025", doi("10.1136/bmjsem-2025-002731"), PART],
  taper: ["Easing off before a race, meta-analysis, 2023", doi("10.1371/journal.pone.0282838"), FULL],
  taperBig: ["The last weeks of 158,117 marathon runners, 2021", doi("10.3389/fspor.2021.735220"), FULL],
  run: ["Strength training for runners, meta-analysis, 2024", doi("10.1007/s40279-024-02018-z"), FULL],
  ride: ["Heavy strength training for cyclists, meta-analysis, 2025", doi("10.1007/s00421-025-05883-2"), FULL],
  injuries: ["Exercise against running injuries, meta-analysis, 2024", doi("10.1007/s40279-024-01993-7"), PART],
  bouts: ["Interval length and VO2max, meta-analysis, 2019", doi("10.1016/j.jsams.2019.01.013"), FULL],
  formats: ["Intervals in trained athletes, meta-analysis, 2025", doi("10.3389/fphys.2024.1486526"), PART],
  gain: ["12 weeks of training in 30 runners, 2022", doi("10.1249/MSS.0000000000002968"), FULL],
  gainShort: ["Two ways to set training paces, 2023", doi("10.1519/JSC.0000000000004452"), SUMMARY],
  races: ["Race times of 2,303 runners, 2016", doi("10.1186/s13102-016-0052-y"), FULL],
  marathon: ["From half to full marathon, 8,261 runners, 2026", doi("10.3389/fphys.2025.1718298"), FULL],
  coffee: ["Caffeine and sleep, meta-analysis, 2023", doi("10.1016/j.smrv.2023.101764"), FULL],
  coffeeTimes: ["Caffeine 4, 8 and 12 hours before bed, 2025", doi("10.1093/sleep/zsae230"), PART],
  evening: ["Evening exercise and sleep, 2025", doi("10.1038/s41467-025-58271-x"), FULL],
  eveningLab: ["Evening exercise, meta-analysis, 2019", doi("10.1007/s40279-018-1015-0"), FULL],
  longer: ["Better sleep for athletes, review, 2023", doi("10.1186/s40798-023-00599-z"), FULL],
  naps: ["Naps in athletes, review, 2021", doi("10.2147/NSS.S315556"), PART],
  sigh: ["Five minutes of breathing a day, 2023", doi("10.1016/j.xcrm.2022.100895"), FULL],
  slow: ["Slow breathing and stress, meta-analysis, 2023", doi("10.1038/s41598-022-27247-y"), PART],
  stretch: ["Stretching, agreement of 20 experts, 2025", doi("10.1016/j.jshs.2025.101067"), PART],
  rolling: ["Foam rolling, meta-analysis, 2019", doi("10.3389/fphys.2019.00376"), PART],
  screens: ["Screens and sleep, panel of 16 experts, 2024", doi("10.1016/j.sleh.2024.05.001"), FULL],
};

/** [name, how strong, what was found, what the app does with it, sources] */
export const FINDINGS = {
  "Your numbers": [
    ["FTP", "weak", "In 17 cyclists, 95% of the best 20 minutes was close to critical power on average, but for about one in three it was over 13 watts off. 87 others held their FTP for about 44 minutes, not an hour.", "Your FTP is 95% of your best 20 minutes in 90 days, or your best hour if that is higher. It is an estimate, shown with its date. What you enter yourself always wins.", ["ftp", "ftpTime"]],
    ["Run threshold", "moderate", "In more than 25,000 runners, the best 400, 800 and 5,000 metres in training predicted their marathon, about 8% off on average. This speed is above the lactate threshold.", "Your threshold pace comes from those three distances. It is faster than you can run for an hour. Without a hard 5 km the app says that it is a guess.", ["speed", "speedCheck"]],
    ["Easy pace", "weak", "In 26 studies with 527 runners, easy running ended at 82% of critical speed on average. How it was measured made a big difference.", "Easy runs are 70 to 80% of your threshold speed. Faster than 82% no longer counts as easy. You should be able to talk.", ["easyPace", "thresholds"]],
    ["Pace on hills", "weak", "10 elite mountain runners showed on a treadmill how much energy each slope costs. Uphill this fits 29 other runners. Downhill it may be too low.", "Your pace is corrected for hills before the app works out load and threshold. On steep descents that is a rough guess.", ["hills", "hillsCheck"]],
    ["Highest heart rate", "strong", "351 studies with 18,712 people: 208 minus 0.7 times your age is right on average. About one in three is more than 10 beats off.", "The app uses the highest value it measured, and your age only if that gives more. Do you know your real maximum? Then enter it.", ["hr", "hrCheck"]],
    ["Threshold heart rate", "weak", "In 165 runners it was 91% of the maximum on average. Working it out like that was up to 9 beats off for most of them.", "The app takes 88% of your maximum, between runners and cyclists. Enter your own if you know it.", ["thresholds"]],
    ["VO2max", "weak", "A formula from 46 cyclists read about 7 points too low in 49 others. Watches were right on average, but up to 10 points off for one person.", "You see the value of your watch. Without one, the app makes a rough estimate from your best 5 minutes of riding or your best 5 km run.", ["vo2", "vo2Check", "watch"]],
    ["Fitness and fatigue", "judgement", "A model from 1990: training gives fitness and fatigue, and both fade. It can follow old results, but newer studies found it poor at predicting new ones.", "Fitness is your average load over 42 days, fatigue over 7 days. Those days are a habit, not a finding. The lines do not predict a race.", ["model", "modelCheck", "modelNew"]],
  ],
  "What you do today": [
    ["Recovery", "moderate", "8 small studies, 199 people: training by HRV did at least as well as a fixed plan. The small extra gain can be chance. Seven of them measured in the morning.", "If your HRV of 7 days drops below what is normal for you, the day gets easier. Your watch measures at night, which is less well tested.", ["hrv", "hrvNight"]],
    ["Easy and hard", "moderate", "13 studies with 348 athletes: no mix of easy and hard clearly won. In 38 recreational runners, much more hard work gave the same result in less time.", "At least 70% of your time stays easy. If it was less, today becomes easy too. The 70% is our choice.", ["mix", "mixRuns", "mixHard"]],
    ["Longest run", "weak", "5,205 runners: a run over 10% longer than any in 30 days came with 1.5 to 2.3 times as many overuse injuries. A smaller study found no link.", "No run goes more than 10% over your longest run in 30 days. A careful limit, not a promise: most injuries came without such a jump.", ["spike", "spikeAgainst"]],
    ["A short night", "moderate", "69 publications: one short night made endurance about 3% worse, a night without sleep about 7%. Skills suffered more.", "After a very short night the session stays, but a quarter shorter. The quarter is our choice.", ["sleep"]],
    ["After being ill", "weak", "114 infections in athletes: half needed 8 days or more before full training. After COVID-19, half of 456 top athletes needed 10 days or more.", "You start again with 3 to 14 easy days. The longer you were ill, the more. The number is our choice. With heart signs you see a doctor first.", ["ill", "covid"]],
  ],
  "Your plan and your goal": [
    ["Before a race", "moderate", "14 small studies: less training for up to 3 weeks, with the same hard sessions, made people a bit faster. In 158,117 marathon runners, a strict 3 weeks went with faster times.", "The plan gets shorter in the last 7 to 14 days, and keeps the hard work in it. The exact days are our choice.", ["taper", "taperBig"]],
    ["Strength", "weak", "On average, heavy strength training made runners and cyclists a bit faster, without a higher VO2max. The studies are small, and some found no gain.", "If you choose strength, you get two short sessions a week. Give it at least 8 weeks. The app does not promise fewer injuries: that is not proven.", ["run", "ride", "injuries"]],
    ["Intervals", "weak", "For VO2max, hard parts of 2 minutes or longer work well, and shorter ones can too. For race times no kind is proven best.", "The hard days mix longer and shorter intervals.", ["bouts", "formats"]],
    ["A goal with a time", "judgement", "In 12 weeks, 30 runners got 3 or 6% faster on 10 km, by the plan they had. In 5 weeks, 22 men ran 5 km 5 to 7% faster. We found no study that lasted a year.", "Up to 3% faster in 6 weeks is called realistic, up to 5% ambitious. The app never calls more than 10% faster realistic. Those limits are ours.", ["gain", "gainShort"]],
    ["From one race to another", "moderate", "2,303 runners: one race predicts another well on average, up to a half marathon. Half ran a marathon at least 10 minutes slower than predicted.", "Your best hard run says where you stand. For a marathon the app warns that it often takes longer.", ["races", "marathon"]],
  ],
  "What the app leaves out": [
    ["The 10% per week rule", "moderate", "In 532 new runners, a plan with this rule gave just as many injuries. In 5,205 others, more distance from week to week had no link with them. Some smaller studies do find one.", "The app never says that a week raises your risk of an injury. It grows by about 10% out of habit, and limits one long run instead.", ["weekly", "spike"]],
  ],
  "Not in the app yet": [
    ["Coffee", "moderate", "24 studies: 45 minutes less sleep on average. In 23 men, one coffee 4 hours before bed did no clear harm, but four at once did, even 12 hours before.", "Comes with the sleep advice, without one exact hour for everybody.", ["coffee", "coffeeTimes"]],
    ["Training late", "moderate", "14,689 people: hard training close to bedtime went with later and shorter sleep. If it ended 4 hours or more before, little changed. Two authors work for the watch maker.", "Comes with the sleep advice.", ["evening", "eveningLab"]],
    ["Longer sleep", "weak", "In four small studies, athletes who slept longer for days or weeks did better. Most had no group to compare with.", "Comes with the sleep advice, without promising a result.", ["longer", "naps"]],
    ["Screens", "weak", "16 experts agreed that what children and teenagers do on a screen before bed harms their sleep. About adults, or about light alone, they did not agree.", "Comes with the sleep advice. It will not say that blue light ruins your sleep.", ["screens"]],
    ["Breathing", "weak", "One study: 5 minutes with long breaths out gave a slightly better mood right after, more than meditation did. Both made people less tense. Sleep did not change.", "Comes as a short exercise to calm down, not to sleep better.", ["sigh", "slow"]],
    ["Stretching", "moderate", "20 experts agree: you get more supple, but it does not prevent injuries in general or speed up recovery. Foam rolling makes sore muscles a little less sore.", "Comes as short routines, without that promise.", ["stretch", "rolling"]],
  ],
};

const read = (how) => Object.values(S).filter((source) => source[2] === how).length;

export const COUNTS = {
  findings: Object.values(FINDINGS).flat().length,
  sources: Object.keys(S).length,
};

const GRADES = {
  strong: "Many studies say the same",
  moderate: "Some good studies, or one very large one",
  weak: "Small, few or mixed studies",
  judgement: "Our own choice, close to what coaches do",
};

const OURS = [
  "How many hard days you get in a week: 1, 2 or 3, by your level, and a day off every week",
  "Up to about 10% more training per week, and an easier week after three",
  "An easier week if your fatigue is far above your fitness",
  "The exact workouts, and a test about every five weeks",
  "How many days you start easy after an illness or a break",
];

const source = (key) => {
  const [name, href, how] = S[key];
  return h("li", {}, h("a", { href, target: "_blank", rel: "noreferrer" }, name), " ", h("span", {}, how));
};

const row = ([name, grade, found, does, sources]) =>
  h(
    "article.finding",
    {},
    h("div", {}, h("h3", {}, name), evidence({ grade, text: GRADES[grade] })),
    h("div", {}, h("p.label", {}, "Found"), h("p.soft", {}, found), h("ul.sources", {}, sources.map(source))),
    h("div", {}, h("p.label", {}, "In the app"), h("p", {}, does)),
  );

export async function research() {
  return [
    h("div.top", {}, h("p.label", {}, `${COUNTS.sources} studies`), h("h1", {}, "What the research says"), h("p.what.soft", {}, "Nothing in the app comes out of the blue. Here you see what was found, what the app does with it, and how sure that is.")),
    section(
      "How sure is it",
      null,
      h("ul.grades", {}, Object.entries(GRADES).map(([grade, text]) => h("li", {}, evidence({ grade, text }), h("span.soft", {}, text)))),
      h("p.note", {}, `We read ${read(FULL)} studies in full and ${read(PART)} partly. Of ${read(SUMMARY)} we found no free copy that we could open, so we only read the summary. For each finding we also looked for studies that say the opposite.`),
    ),
    ...Object.entries(FINDINGS).map(([title, rows]) => section(title, null, h("div.findings", {}, rows.map(row)))),
    section("What is only our judgement", null, h("p.soft", {}, "For these we found no good proof, so we chose what most coaches do."), h("ul.list", {}, OURS.map((text) => h("li", {}, text)))),
    h("p.note", {}, "Studies tell what works on average, and you are one person. They were read and compared with the help of AI, not by a doctor or a scientist. This is not medical advice. ", h("a", { href: "https://github.com/nadecocompany-stack/VO-2SS/tree/main/docs/research", target: "_blank", rel: "noreferrer" }, "All our notes")),
  ];
}
