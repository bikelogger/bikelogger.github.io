# Android reference and parity contract

0.2.38 follows Android 0.5.5 (e3fd9f79) on final approach and arrival. 0.2.37 follows Android 0.5.4 (79338a53) for short post-lift ZERO. 0.2.36 follows Android 0.5.3 (c2751403) for provisional axis recovery. Earlier paired comparisons used Android 0.5.2 (dae4bbf9). Original reference: Android BikeLogger internal 0.5.0, release/bikelogger-internal-0.5.0-20261220, revision 790b8e82eb632426a0acf20d54e47274ca88029f. The Web app must not invent different measurement or lifecycle conditions merely because the browser UI differs. Recompare the upstream implementation and run regression tests when porting a feature. Android and Web still have different platform runtimes.

| Area | Android source | Web 0.2.38 | Status |
| --- | --- | --- | --- |
| T04 gravity | BikeLoggerMotionGravity.kt, BikeLoggerAdaptiveGravity.kt | android-bank.js | Port of T04 gyro-stabilized bins; browser combined callbacks and orientation input |
| T05/T06 axis, offset | BikeLoggerRideAxisLearner.kt, BikeLoggerT04Fusion.kt | android-bank.js | T04/C votes only after accepted fits, signed T04 compensation, C platform, stop and longitudinal corrections, RIDE source blending. Browser orientation replaces Android rotation vector. See the paired replay procedure. |
| Provisional start, static ZERO | MainActivity.kt savePreRideZero, BikeLoggerPreRideZero.kt | android-session.js, ride.js | Same integrated excursion/net, norm, 1 s/35 samples; browser uses 20 ms buckets, Android retains minimum-interval decimation at high rates. Both check gyro agreement on repeated ZERO. |
| Departure | MainActivity.kt onGpsForDeparture | android-session.js RideSession.fix | 2 fixes at >=3 km/h or 1 >=10 km/h; browser speed accuracy unavailable, horizontal accuracy <=35 m substitute |
| T07 moving-start ZERO | BikeLoggerRideFirstZero.kt | android-session.js | Same binning, window, GPS and turn rejection; require true device GPS heading |
| Manual ZERO | MainActivity.kt armBikeZeroTap, sensor callback | AndroidSession.RideSession | Same fresh parked gate, 1 s pose, 10 s expiry |
| Stand-up | MainActivity.kt savePreRideZero | android-session.js | Pre-departure motion and stopped pose gate, AUTO_STAND_ZERO. SHORT_STAND_ZERO requires a prior still ZERO, 300 ms full-rate samples, fresh parked GPS and gyro agreement. No stand-axis calibration |
| IMU gap | BikeLoggerMotionGravity.kt onGyro | android-bank.js, ride.js | Skip long integration; record gap, auto resume; cannot fill absent measurements |
| Display/peaks | MainActivity.kt updateMaxBank, BANK/G UI | ride.js | 10 Hz BANK display, trusted GPS>=15 km/h MAX; G filter 0.8/0.2, 0.08 m/s² deadband and ±4 m/s² clamp; separate T02-style axis for G |
| Normal/debug logging | MainActivity.kt recordBankEstimate, writeGpsWithStoppedThinning, flushCsvIfNeeded | ride.js, detail-store.js | 1 s or >=0.5° change at 10 Hz, stopped 3-fix/2-fix gating, detail raw callback data, 30 s flush with bounded chunk writes. Combined CSV retained inside one exported ZIP; optional raw Web detail.csv in the same archive; GPS fix ID/time/heading/speed and BANK confidence appended, plus native-compatible BIKE streams from available rows. New rides also persist independent GPS and MAX_LEFT/MAX_RIGHT event streams. |
| Log saving | MainActivity.kt, BikeLoggerLogNaming.kt | log-folder.js, ride.js | Session Log switch and STOP export to a selected directory with read-back. Browser history retained. Unsupported browsers use manual ZIP download. |
| Activity hidden/destroy | MainActivity.kt onStop/onDestroy, BikeLoggerRecordingService | ride.js visibility/pagehide, wake lock | Hidden does not STOP; resume on return; destroyed page cannot continue, persisted chunks recoverable; Android foreground service/200 Hz cannot be guaranteed |
| Main UI, vehicle switch, CAR artwork | BikeLoggerDrivingScreen.kt, MainActivity.kt BankAngleDisplay, BikeLoggerCarDisplay.kt, BikeLoggerCarArtwork.kt, BikeLoggerRideControls.kt | index.html, ui.css, ui.js, tire-outline.js | 200px portrait instrument, two columns landscape, fixed controls; CAR GPS/navigation, measured G, 10-second trail and signed peaks. Speed-driven BIKE clouds and roadside scenery in main and compact views |
| Localization | Android language table and navigation phrases | locale.js, translations.js | 24 choices, translated UI and voice subset. Unmatched Web phrases remain Japanese. |
| Settings | MainActivity.kt, BikeLoggerModeStrip.kt | index.html, ui.js | Android grouping and vehicle selector; unsupported controls disabled; 7 taps ON/OFF, detail setting retained; disabled while recording |
| LogViewer | BikeLoggerGpsReplayActivity.kt, BikeLoggerNavLeanMeterView.kt | index.html, ui.js, ride.js, replay-nav.js | Landscape split and CAR inset, full-screen layout, latest saved Web ride on open, direct system picker and separate browser log management, native ellipse contact replay tire with signed black readout, graph and 1/4/16x controls. STOP stays on driving screen, viewer opens only explicitly. Distance graph synchronized with map width; replay NAV + speech, independent recorded-only tracker, no reroutes, scrub recalculates on play; native BIKE ZIP and normal Web CSV local file import, synchronized independent GPS/BANK clocks; CAR ZIP supported with matching GPS and sensor clocks |
| ECO/night | BikeLoggerDisplayMode.kt, BikeLoggerRideControls.kt | ui.js, ui.css, ride.js | Separate display controls, wake-lock release/restore in ECO; optional battery auto-ECO where available, no background service |
| Opening | BikeLoggerOpeningOverlay.kt, MainActivity.kt | opening.js, opening*.webp, opening-engine.mp3 | Original artwork / audio; 2954 ms bike animation. Autoplay attempted immediately; if blocked, silent animation continues without an extra tap |
| Speech and bank summary | MainActivity.kt guide, BikeLoggerBankSectionVoice.kt | voice.js, bank-voice.js, ride.js | Japanese START, departure ZERO, manual ZERO, verified axis, saving/actual result, GPS-corroborated max bank; browser TTS and audio routing replace Android engine. No invented bank result while stationary; original Kotlin detector tests ported. Speed/bearing accuracy unavailable on Web |
| Live/replay map | BikeLoggerLiveNativeMap.kt, BikeLoggerMapSources.kt, BikeLoggerReplayDistanceWindow.kt, BikeLoggerReplayGraph.kt | map.js, map-ui.js, replay-graph.js | GPS marker, heading/north-up, OSM/GSI maps, replay photo/graph; browser tile cache; no offline tile preload |
| Passive BIKE R | BikeLoggerPassiveCurveRadius.kt, BikeLoggerBankSectionVoice.kt | radius.js, voice.js, bank-voice.js | Native BIKE model, corroborated voice, separate toggles; not used by BANK estimator |
| Route planning | BikeLoggerDestinationSearchActivity.kt, BikeLoggerRouteMode.kt, BikeLoggerRouteConditions.kt, BikeLoggerNavRouteStore.kt, BikeLoggerValhallaRouter.kt | nav-core.js, nav-ui.js | Photon explicit search/ranking, manual map selection by crosshair or long press (also on the pre-START live map), nine stops, tap order, recent/named routes/memory points, same motorcycle profiles and Valhalla route legs; optional Overpass goal block and junction supplement |
| Intersection roadbook | BikeLoggerIntersectionMiniMap.kt, BikeLoggerJunctionRasterTiles.kt, BikeLoggerNavPanelPolicy.kt, BikeLoggerNavSwipePage.kt, BikeLoggerMapSources.kt | junction.js, nav-core.js, nav-ui.js, ui.css | Fixed inbound-up, actual raster + route centreline, native OSM/GSI/photo settings, blue route and GPS-projected vehicle marker, two-page switch and G approach. Live rolling speed predictor, marker interpolation and optional Overpass vector fallback; traffic symbols supported separately; GSI photo ink requires CORS. |
| Inline BIKE/CAR guidance | BikeLoggerInlineNavigator.kt, BikeLoggerGoalArrival.kt, BikeLoggerRoadWaypointArrival.kt, BikeLoggerTurnAngles.kt, BikeLoggerTurnFinalCue.kt | nav-core.js, nav-ui.js, voice.js | Roadbook, voice and ETA, segment projection (rather than nearest vertex), GPS stop/arrival/reroute gates; opt-in OSM goal block, platform-specific audio cue |
| Route R and provisional B | BikeLoggerRouteCurves.kt, BikeLoggerInlineNavigator.kt, BikeLoggerNavVoicePolicy.kt, BikeLoggerBrakeCountdown.kt | route-curves.js, curve-ui.js | Native centreline R, 5s separate card, 2.5s first-bend voice, B anchor/100/50 m, junction/GPS priority, replay; optional developer bank-equivalent speed cue on straight approaches. No road-width lookup or safe-speed estimate. |
| Rain | BikeLoggerJmaRainLayer.kt, BikeLoggerLiveNativeMap.kt | rain.js, map.js | JMA observation overlay with JST time, 5 min refresh, expanded two-finger swipe, offline status. Uses canvas transparency in place of Android pixel processing. |
| BIKE riding style | BikeLoggerRidingStyleLearner.kt, MainActivity.kt | traffic-core.js, ride.js, curve-ui.js | Independent per-minute bank and braking peaks, 300 ms hold, 20 min window, STOP-only adaptation. Web confidence gates apply. |
| Traffic regulations (trial) | Android traffic experiment 0.5.2 (dae4bbf9) | traffic-core.js, traffic-ui.js, traffic-osm.js, voice.js | Confirmed speed changes, stopped sign, multi-stop route and passive approach cues, brake lead and STOP-only BIKE deceleration learning. Japan loads regional snapshots automatically via traffic-japan.js. Daily JARTIC feed with on-demand downloads. No replay traffic. Unavailable directions are omitted. Overseas coverage depends on OSM. |
| BIKE ZIP exchange | BikeLoggerGpsReplayLog.kt, MainActivity.kt minimal ZIP members | ride-zip.js, log-import.js, replay-graph.js | Offline read-only native ZIP/Web CSV import; native BANK confidence and clock alignment, Native-compatible BIKE export from recorded Web rows where sufficient GPS is available; old GPS time approximate and flagged in info.csv, original Web CSV and optional raw detail included. GPS-free and CAR Web archives retain replay data. Large ZIP import ignores diagnostic members. |
| Departure forecast | BikeLoggerDepartureWeather.kt, MainActivity.kt | weather.js, ride.js, voice.js | Optional Japanese speech and settings summary. CAR forecast uses GPS departure. |
| CAR G measurement, CAR ZIP replay | BikeLoggerCarG.kt, BikeLoggerCarStartReferencePolicy.kt, BikeLoggerGpsReplayLog.kt | ride.js, ui.js, ride-zip.js, replay-graph.js | Still reference, mount reversal, sampled G, three-sample display, peaks, GPS fallback, Web and native CAR replay. Shared main/inset dial, stationary tap calibration, accumulated 49×49 density and 48 directional peaks. Actual browser axes need device checks |

The Web app is *not* a full identical Android port. For numerical parity beyond the listed paths, the remaining native fallback and orientation models need translation or a shared Kotlin/JS core, followed by identical timestamped sensor/GPS replay on both platforms. No Android app source or actual ride logs are included in this public repository.

Regression commands:

    node test-android-bank.cjs
    node test-android-session.cjs
    node test-log-folder.cjs
    node test-detail-store.cjs
    node test-detail-zip.cjs
    node test.cjs
    node test-language.cjs
    node test-ui.cjs
    node test-bank-voice.cjs
    node test-opening.cjs
    node test-map.cjs
    node test-radius.cjs
    node test-update.cjs
    node test-nav.cjs
    node test-junction.cjs
    node test-rain.cjs
    node test-route-curves.cjs
    node test-traffic.cjs
    node test-ride-zip.cjs

Real Android/iPhone browser tests remain mandatory. The JavaScript tests use simulated IMU/GPS and storage, not the real OS sensor rate, process lifetime or storage quota.

## Paired BANK replay

Use Android 0.5.4 revision 79338a5367ad952d26425826e6de1d4e0a3d8743 with Web 0.2.37. For the historical 0.2.35 measurements below, use Android 0.5.2 revision dae4bbf94894b135d7954c79fa90ffbe7df1c07b. Set ANDROID_SRC to the directory containing the four Kotlin files. Run locally, with PRIVATE pointing to a private temporary directory outside the repository. All event files and traces contain sensitive ride measurements. Do not commit them.

```sh
kotlinc "$ANDROID_SRC/BikeLoggerAdaptiveGravity.kt" "$ANDROID_SRC/BikeLoggerMotionGravity.kt" "$ANDROID_SRC/BikeLoggerRideAxisLearner.kt" "$ANDROID_SRC/BikeLoggerT04Fusion.kt" tools/ReplayBank.kt -include-runtime -d "$PRIVATE/replay.jar"
node tools/replay-bank.cjs "$PRIVATE/detail.csv" "$PRIVATE/events" > "$PRIVATE/web"
java -jar "$PRIVATE/replay.jar" < "$PRIVATE/events" > "$PRIVATE/android"
node tools/compare-bank.cjs "$PRIVATE/web" "$PRIVATE/android"
```

For a second pass use `--session` before a fresh events filename. This mode recomputes Web automatic ZERO events and sends those same events to Kotlin. No native ZERO detection or manual tap reconstruction is attempted. Both modes require Web detail.csv with gyro, individual GPS fix times and ZERO events. Both traces begin with elapsed time, right-positive BANK, source, verified flag, primary BANK and output confidence. A sample with a new session ZERO is compared before applying that ZERO to both engines. Motion callbacks combine gyro then accelerometer. Platform up is recovered from logged snapshots with arbitrary yaw. The timestamps of fixes and platform events are reconstructed from age.

Four existing Web rides gave 229155 motion pairs per pass. With recorded ZERO, 147960 samples at >=15 km/h had mean absolute BANK difference 0.0038 degrees and maximum 0.291 degrees (rounded up). With recomputed shared ZERO the mean was 0.0032 degrees. Source and verification flags agreed in both passes. The quiet subset requires speed below 1 km/h and angular rate magnitude below 2 degrees/s. First verified means first verified output from any selected estimator, not T04 freeze. This is a comparison between implementations with matched inputs. It does not establish real lean accuracy, the correct physical sign, native event timing, or repeatability across different ZERO poses. A change in ZERO can change the selected axis and even reverse the estimated turn. Keep the unblended T04, C and RIDE values for diagnosis.
