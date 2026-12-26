# The metrics

Run `vo2ss metrics`. Formulas and their sources are in [physiology.py](../src/vo2ss/physiology.py).

| Metric | How it is made | Watch out |
|---|---|---|
| FTP | 95% of the best 20 minutes in 90 days, or the best full hour if higher | Only as good as your hardest effort |
| Run threshold | Critical speed from the best 400 m, 800 m and 5 km in 90 days, corrected for hills | Needs a hard 5 km |
| Maximum heart rate | The highest you reached (30 seconds), or 208 − 0.7 × age if higher | From age it can be 10 or more beats off |
| Threshold heart rate | 88% of the maximum | Our own choice: enter yours if you know it |
| VO2max | From Garmin, the best 5 minutes of riding, or the best 5 km run | Estimates that will not agree exactly |
| Load | From power, else pace, else heart rate, else time. One hour at threshold is 100 | From time only it is rough |
| Fitness, fatigue, form | Average load over about 42 and 7 days. Form is fitness minus fatigue | Too low in the first 6 weeks |
| Easy, moderate, hard | Time in three zones over 4 weeks of running, riding and swimming | Heart rate reacts late in short intervals |
| At the same heart rate | Power or pace per month between 78% and 88% of threshold heart rate | Heat and tiredness also change it |
| Recovery | The last 7 days against the 60 days before. Outside half a standard deviation is low or high | Needs 21 days of data |

## Good to know

- **What you enter wins.** The app never changes your FTP by itself. It tells you when a hard effort shows more.
- **An easy ride is not a test.** If your heart rate stayed under 88% of the maximum, the app says the
  estimate is probably too low, and uses heart rate for the load instead.
- **Old workouts keep their own FTP.** A new value counts from the day you enter it.
- **Copies count once,** so a ride from your watch and from MyWhoosh is not double load.
- VO2max from the best 5 minutes was tested with 46 trained road cyclists. For others it is a rougher guess.
