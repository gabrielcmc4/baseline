# Baseline Rec (iOS)

Native recorder for iPhone, for what a web page cannot do on iOS:

- **Record straight onto an SSD / USB drive** plugged into the iPhone (folder chosen once, remembered).
- **Real frame rates and sizes** from the camera's own formats (720p/1080p/4K, 24–240 fps as the lens allows), HEVC, H.264 or ProRes.
- **Fast shutter cap** (auto exposure that never goes slower than 1/500, 1/1000 or 1/2000 s): less ball blur.
- Stabilisation off, 8-bit SDR (no HDR/HLG), focus and white balance locked when recording starts: the court calibration and the ball colour stay fixed.
- **Hardware buttons** (volume, Camera Control, Bluetooth remotes): first press starts, then each press marks a highlight.
- Court guide, level, dim screen, point buttons, battery and minutes-left estimate.
- Same time file as the web recorder: `<video>.baseline.json` (`format: "baseline-rec"`, `startMs`, `marks`), start time also in the name (`_bl<epoch ms>`) and in the movie's creation date.

## Build

The Xcode project is generated from `project.yml` with [XcodeGen](https://github.com/yonaskolb/XcodeGen):

```
brew install xcodegen
cd ios && xcodegen generate && open BaselineRec.xcodeproj
```

GitHub Actions (`.github/workflows/ios.yml`) builds it unsigned on every change, so the code is checked without a Mac.

To install on a phone you need either a Mac with Xcode (free Apple ID: the app runs 7 days, then must be reinstalled) or an Apple Developer Program account (US$ 99/year) for TestFlight, which can be fed from GitHub Actions without a Mac.

## TestFlight without a Mac

`.github/workflows/ios-testflight.yml` archives, signs (cloud-managed signing from an App Store Connect API key) and uploads to TestFlight. Needed once:

1. Apple Developer Program membership (US$ 99/year).
2. In App Store Connect, a new app with bundle id `app.baseline.rec` (name e.g. "Baseline Rec").
3. An App Store Connect API key (role App Manager) and four repository secrets: `APPLE_TEAM_ID`, `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8`.
4. Actions > "iOS recorder to TestFlight" > Run workflow. The build shows up in the TestFlight app on the iPhone after Apple's processing (minutes).
