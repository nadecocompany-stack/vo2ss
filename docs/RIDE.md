# Riding indoors

The Ride page of the app connects to a smart trainer, shows a 3D road and saves the ride in your training
data. It is part of the app, not a second one. The code is in [`src/vo2ss/web/ride/`](../src/vo2ss/web/ride).

**Not proved yet:** it was built and tested with a pretend trainer that speaks the same bytes. It still needs a
first ride on a real D500 and a real KICKR CORE 2.

## Connect

- **Browser:** Chrome or Edge. Safari and Firefox cannot use Bluetooth from a web page. On a Mac the Ride page has
  a button that opens VO-2SS in Chrome; the first time, macOS asks whether VO-2SS may control it. Elsewhere, make
  Chrome or Edge your usual browser.
- **Close Zwift, MyWhoosh and other apps first.** Only one app can control the trainer.
- **Each person runs VO-2SS on their own computer**, with their own trainer.
- **Zwift Cog:** choose virtual gears. Without them you have one gear. Change with the arrow keys or on the screen.
  The Zwift Click buttons do not work here, as Zwift keeps their language to itself.

## Training

Choose **Training** on the Ride page. Watts come from your FTP.

| | |
|---|---|
| Roads | Flat ride, rolling hills, mountain climb. No target: the trainer follows the road |
| Endurance | Recovery spin 30 min, endurance 60 min |
| Intervals | Sweet spot 3 × 10, threshold 2 × 20, over and under 3 × 9, VO2max 5 × 3, 30/15 two sets of 10, sprints 8 × 15 s |
| FTP test | Ramp test (75% of your best minute), 20 minute test (95% of the mean) |

A test changes your FTP only when you press **Use it** afterwards, and never on the pretend trainer. These are
common formats; none is proven better than another. The health rules of the advice count here too: ill, injured
or with symptoms there is no training to choose, and without answers to the health questions only easy rides.
The list is in [`indoor.py`](../src/vo2ss/indoor.py).

After the last part a workout starts again from the first, warm-up included, until you press **End**. The screen
counts the rounds. A test does not start again.

## Your own workout

Choose **My own** and fill in a row for each part: minutes, watts and, if you like, a cadence. Part of the list can
repeat, such as part 2 to 3, five times. Everything is saved in this browser as you type, up to 6 hours per workout.

Under **Your limits** you can set the most watts and a cadence to aim for. They count in every workout, not in an
FTP test. The trainer cannot make you turn at a certain speed: the screen shows the cadence to aim for, colours the
number when you are more than 5 away from it, and says so after 10 seconds. On a free ride you decide the power, so
the app cannot hold you back, but it makes a hill softer while you are over your limit.

## Watts that follow you

In a workout, when your legs slow down in a hard part for 12 seconds (under about 70 turns a minute, or 80% of
what you turned in the warm-up), the target eases by 5%, down to three quarters. After a minute of turning well
it comes back bit by bit. You can switch this off, and `−` and `+` always win. Under 55 turns a minute the
trainer lets go for a moment. A test never eases.

Cadence comes from the trainer. It is on the screen and in the saved ride. A trainer that sends none shows `–`,
and then the watts do not follow your legs.

## All your rides

**Progress → Rides** shows every ride there is, from this page, Garmin and files: time, distance, km/h, average and
weighted watts, best 20 minutes and 5 seconds, cadence, heart rate, climbing and load. Above it are the totals of
4 weeks, this year and ever.

A ride without a heart rate counts the same as any other: its load comes from the watts and your FTP. Without watts
too, the load is a guess from the time. A number that was not measured is only left out of its own average.

## Why it feels direct

- Your speed is worked out on your own computer, 120 times a second. The trainer only gives power, cadence and heart rate.
- The trainer hears about a hill 0.4 seconds and its own delay early. Only the newest command is sent, so nothing piles up.
- The land is made in a separate worker. When a computer cannot keep up, the picture first gets fewer points and then
  simpler shadows. It never has more than 2.6 million points, also on a large screen.

## What is real

- **Forces:** gravity, tyres, air, bearings, chain and wheels, after Martin et al. 1998 (doi 10.1123/jab.14.3.276).
  Air gets thinner higher up. Wind helps or holds you back, depending on where the road goes.
- **Behind somebody** the air holds you back up to about a third less, and the trainer gets lighter too.
- **Corners:** you brake for them, at most 4 m/s² sideways.
- **Workouts:** the trainer holds the watts. When your cadence falls under 55 it lets go for a moment.

The drag of each way of sitting, the braking and the shelter curve are our own estimates. How a trainer turns the
wind and drag into resistance differs for each brand, and so does the weight it counts with for virtual gears.

## How the picture is made

Everything is worked out in the app: no photos, no downloads, no other libraries.

| Effect | How | Where |
| --- | --- | --- |
| Atmospheric scattering | Sunlight through air, dust and ozone over a round earth. It makes the blue sky, the red evening and the haze | `air.js` |
| HDR sky | That sky, with its clouds, lights every surface and is mirrored in it. It is computed, not a photo (HDRI) | `air.js`, `scene.js` |
| Procedural noise | Seven materials, made on the graphics chip at the start | `materials.js` |
| Normal, roughness and occlusion maps | One set for each material | `materials.js` |
| PBR materials | GGX reflections, for asphalt, rock, lacquer, metal, skin and cloth | `shaders.js` |
| Soft shadows | Sharp where something touches the ground, softer further away (PCSS) | `shaders.js` |
| Subsurface scattering | Light through leaves, grass, skin, snow and the tops of waves. Estimates, not a full simulation | `shaders.js` |
| Ambient occlusion | Darker in corners and under things, from the distances in the picture | `shaders.js` |
| Erosion noise | Less detail on steep slopes, and grooves where water runs down | `noise.js` |
| Waves | Seven Gerstner waves, with foam and a view of the bottom | `shaders.js` |
| Motion blur | The road blurs with your speed, riders stay sharp. Off when your computer asks for less motion | `shaders.js` |

## The rider

The body, face, helmet, gloves and shoes are one smooth skin, also made in the app: `person.js` describes bones with
muscles around them and draws a net over that. `skeleton.js` holds 24 bones that pedal, stand up and go low in the
drops. It is a general person, not made after anybody. The bike is still made of simple tubes, in `cyclist.js`.

## What the browser keeps

Your choices, your own roads and a ride that is not saved yet stay in the browser you ride in. A saved ride is in
your training data with the rest, so it is also in a copy you make in Settings.

## Test it

```bash
node --test tests/web/ride.test.js
```

## Keys

`Space` pause, `C` view, `F` full screen, arrows for gears or an easier or harder workout, `Esc` end.

## Later

Riding together with friends over the internet. That needs a small server to pass on where everybody is.
