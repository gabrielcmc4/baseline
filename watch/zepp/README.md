# Baseline on Zepp OS watches (Amazfit)

A **workout extension**: a page that lives inside the watch's own workout (Tennis, Padel, any sport), so heart rate and the workout keep
recording while you use it.

- **★ Highlight**: tap after a point you want to see again. Baseline later shows the rally that ended just before the tap.
- **+ ME / + OPP**: count points; the tennis score (games, sets, tie-break) shows on the page. **UNDO** (DESF.) takes back the last point.
- **✓ / …**: whether the session has reached the phone yet. Marks are kept on the watch until it has.
- **Live rally** (optional): if the Baseline recorder on the phone is analysing while it records, a highlight shows the rally it saw
  (balls, winner, speed and spin of the last shot, and its path seen from above) for 9 seconds. Tap the card to close it.

Every mark is only a wall-clock time (Unix ms). Baseline lines them up with a video by the time the video started (see `js/marks.js`).

## Getting the marks to Baseline

The Zepp phone app keeps each session (Profile > the watch > Baseline > Settings). Each one has an **Open in Baseline** link
(`…/baseline/#marks=B1.z…`). Opening it stores the marks in that browser and, when signed in, in the account, so the computer gets
them too. Then open the video: the **Watch highlights** panel appears in the report, and the ★ filter selects the shots of those
rallies (for the trimmed video, for example).

## Devices

Needs Zepp OS API 3.6 or later: T-Rex Ultra, T-Rex 3 / 3 Pro / Ultra 2, Falcon, Cheetah / Cheetah Pro / Cheetah 2, Balance / 2 / 3,
Active / Active Edge / Active 2 / Active 3, Bip 6, Bip Max, Active Max (from Zepp's device list, Nov 2026). Only round screens are
built for now.

## Build and install (developer)

```
npm i -g @zeppos/zeus-cli
cd watch/zepp && npm i
zeus build            # makes dist/*.zab
zeus preview          # signs in with a Zepp developer account and shows a QR code
```

On the phone: Zepp app > Profile > Settings > About > tap the Zepp icon 7 times to turn on Developer Mode, then Profile > the watch >
Developer Mode > Scan, and scan the QR code. On the watch, start a Tennis workout, open its data pages editor and add **Baseline**.

`appId` 1139128 is registered in the Zepp developer console (account of the project owner).

## Tests

`node --import ./tools/zepp-mock/register.mjs tools/watch-test.mjs` (from the repository root) runs this code against stand-ins for the
watch and phone APIs. `node tools/marks-test.mjs` checks the marks format, including that the watch's code and score agree with the site's.
