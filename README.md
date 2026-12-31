# BikeLogger Web

[Open the logger / 計測画面](https://bikelogger.github.io/)

Experimental motorcycle lean angle and GPS logger. The initial language follows browser preferences, with US English as the fallback. No account or tracking SDK. Basemap tiles are retrieved from OSM or GSI. Place search and road routing use Photon and Valhalla demo servers for evaluation.

## 0.2.82 · インターネットラジオ（試験）

- 再生中は対応ヘッドセットの曲送り・曲戻し、または ♪ と局名の左フリック（次）・右フリック（前）で検索結果から選局します。電話操作には介入しません。
- ご当地ラジオは初期設定でオン。先頭で「前」を押しても末尾へ戻りません。最寄り局が変わったら次の「送り」でその局を選びます。国内の対応局を距離順で表示し、位置不明の局も末尾に残します。現在地が分からない場合は人気順です。距離は端末で計算し、移動しても再生中の局を自動変更しません。
- 設定の最上部「ラジオ」から、ジャンル・地域で Radio Browser の局を検索し、放送局を選んで再生・停止できます。
- START/STOP 横の ♪ から再生・停止できます。再生中は選局だけで切り替わります。欧州・米州・日本・韓国の局を登録言語やタグで絞ります。曲ごとの判定はできません。同じ国・局名・サイトの配信を公称ビットレートの低い順に試し、不明なものは最後に試します。選局時には局名と国も Radio Browser に送ります。
- HTTPSのMP3/AAC系の直接配信のみを候補とします。各局の利用条件・配信地域やブラウザ対応によって再生できない場合があります。配信・録音・オフライン保存は行いません。
- 放送局・検索条件・音量・音声案内優先の選択は端末内に記憶し、起動時には自動再生しません。START/STOPやECO・設定を閉じる操作とは独立しています。通信失敗時は最大3回再試行します。
- 音声案内（ナビ・規制・バンク角・天気等）の再生中は音量を通常の20%にします。iPhone/iPadは端末の音量に従い、案内中にミュートを試みます。iOSのバックグラウンド再生、音声案内との同時利用は実機確認が必要です。
- 自動更新はラジオ再生中も待機します。32/64/128 kbpsは音声データの理論値で約14/29/58 MB/hです。
- ラジオの検索条件をRadio Browserへ送信し、再生時は放送局に直接接続します。GPS・走行ログをラジオサービスには送信しません。検索は Radio Browser の公開API ([仕様](https://api.radio-browser.info/))。

## 0.2.45 · ナビ操作と速度標識の配置

- ナビ操作はREC横に配置。地図全画面時のみ地図上に戻す。
- 速度規制標識は地図左下に戻し、直径60pxに拡大。

## 0.2.44 · 走行表示と英語案内

- 最高速度はREC横に表示。補完データの参考値は灰色破線の丸で区別し、地図全画面では地図上に表示。
- 自車はAndroid版と共通の画像を使い、CARは左右Gの絶対値0.10/0.22、BIKEはバンク角の絶対値5°/20°で姿勢を切替。
- 英語選択時の経路取得と交差点・速度案内を英語化。日本語は「40キロ規制です」に短縮。

## 0.2.43 · 起動時の自動更新

- 起動時に新しい版を確認し、ダウンロードとバージョン確認が完了したら画面を一度だけ再読み込みします。確認ボタンや更新ページの操作は不要です。復帰時・通信復旧時にも確認します。
- 記録中・ログ保存中・入力中は画面の切り替えを保留します。通信に失敗しても前の版を使えます。アプリの更新で走行ログや規制データは削除しません。
- 手動確認は設定内の1回の操作で完了します。旧版からの復旧用に update.html は引き続き利用できます。

## 0.2.42 · 案内図の文字と配置

- 交差点までの距離・角度は案内図の寸法で決定。横画面の27px上限を廃止し、Android版の左下の余白に合わせました。従来の大きな文字は維持します。
- カーブ案内の入口距離は下中央に配置。B、R、入口距離と操作ボタンが重ならないように調整しました。

## 0.2.41 · 設定の整理

- 開発者向けを除く通常のスイッチは初期値ON。保存済みの選択は維持。画面の向きは自動のみで、位置情報はブラウザの許可に従います。
- 規制情報が足りない場合は自動補完します。外部サービスに送る情報とヘルプはプライバシーポリシーに掲載。全画面はMAP、規制データの手動管理は開発者モードに移動しました。
- 設定の翻訳漏れを修正。選択言語で未翻訳の項目には英語を使用します。

## 0.2.40 · 発進前の向きと設定

- BIKE・CAR共通で、端末の重力方向が約0.9秒安定すると縦・横・上下逆を自動選択。GPS精度20m以内で10km/h以上を1回、または4km/h以上を連続2回検出するとSTOPまで固定。GPSが使えない場合は手動指定も可能。
- 「案内言語」で画面と音声の言語をまとめて選択。交通規制の注意事項は折りたたみ表示。

## 0.2.39 · 初期言語の自動選択

初回はブラウザの優先言語を順番に確認して、地域まで一致する設定、次に同じ言語の設定を探します。対応する言語がなければ英語（米国）を使用します。手動で選んだ言語は次回も維持します。「Language / 言語」で Auto を選ぶと自動選択に戻ります。地域や現在地の取得は不要です。翻訳が未登録の文言は英語や日本語で表示されます。

## 0.2.38 · ゴール付近の案内図

最後の案内交差点を通過したら、目的地を中心に地図・青い経路・赤い G ピンを表示します。ピンの先は選んだ地点を指し、経路は道路上の終点まで描きます。GPS 精度が 35 m 以内のときは自車位置を表示し、接近に合わせて縮尺を変更します。地図タイルを取得できないときも経路とピンは残ります。

自動到着時は到着地点の案内図を小窓に 10 秒間残します。走行記録と LogViewer の再生は継続します。

## 0.2.37 · 車体を起こした後の短い静止を検出

BIKE で最初の約 1 秒の静止を取得した後、発進前に姿勢が 7〜55° 変化し、直近 2 秒以内の GPS が停止を示す場合、約 0.3 秒の安定した姿勢で ZERO を仮更新します。短い区間は加速度とジャイロの両方が連続し、ジャイロによる予測と重力方向の差が 2° 以内の場合だけ採用します。詳細ログでは `SHORT_STAND_ZERO` として確認できます。

その後に通常の約 1 秒の静止を確認できれば、姿勢の一致を確認して更新します。手動 ZERO と CAR の動作は従来どおりです。スタンドのスイッチや車体の直立を直接検出する機能ではありません。端末の付け替えや体の動きでも姿勢は変わります。

## 0.2.36 · 未確定のロール軸を再学習

Android 0.5.3 と同じ条件で、最初の軸候補に引きずられて学習が進まない場合に候補を選び直します。方向の一致度が 0.80 以上で十分な回転があり、新候補が 8° 以内に 0.5 秒以上、6 回以上まとまった場合に限ります。観測が 250 ms を超えて途切れた場合は数え直します。左右の判定も新しい候補でやり直します。左右判定が 3 回以上進んだ軸、確定済みの軸、直立待ちの軸は置き換えません。

## 0.2.35 · バンク角推定の照合

- Android 0.5.2 と同じく、ロール軸の候補を更新できたときに左右の判定を進めます。0.2.18～19 で加えた Web 独自の先行判定を外しました。
- C 方式の停止中・直進中の重力補正、姿勢センサーによるドリフト補正、加減速補正を更新。T04 と T02 の加速度補正に符号確定後の軸を使用します。
- 詳細 CSV の末尾に T04、C、RIDE の個別角度、C の確定状態・信頼度・判定回数、出力信頼度を追加しました。
- [オフライン比較手順](ANDROID_PARITY.md#paired-bank-replay)を追加。ZERO 条件で左右の判定が変わる場合があります。再生比較は実車の傾きや左右の正しさを保証しません。

## 0.2.34 · 車体起こし、交差点、ログ、言語

- 発進前に静止、車体の起こし動作、再静止を検出し、停車と姿勢の一致を確認して ZERO を更新。バンク角に C 系の補助推定を追加し、前後 G は独立した T02 系の推定を使用。Android とセンサー入力や補正条件に差があり、実車での比較は未確認です。
- 交差点の自車位置を速度で補間。音声タイミングには補間位置を使いません。設定の「周辺道路で到着判定・交差点を補完」は初期 OFF。ON の場合、実ナビ中に目的地と接近した交差点の座標を Overpass API に送り、道路で囲まれた街区の到着判定と地図タイル未取得時の道路描画を補います。通信失敗時には従来の判定で続行します。
- 通常ログの記録間隔に依存せず GPS と左右の最大バンク角更新を記録。ZIP 内の gps.csv、bank.csv に反映。従来のログも引き続き書き出せます。
- LogViewer の横画面は左に地図、右にグラフ。手動回転時の操作方向と CAR 再生表示を調整。
- 設定で 24 言語を選択できます。Android 版の訳語と音声案内の定型文を使用します。訳がない場合は英語、Web 固有の未対応文は日本語です。音声は端末の対応言語に依存します。

## 0.2.33 · 気象庁の雨域・走行スタイル学習・カーブ進入速度

- MAP → 雨表示 で国内の走行地図に気象庁の観測雨域を重ねます。初期値はOFFです。地図拡大時は2本指の左右スワイプでも切り替えられます。観測時刻は日本時間です。雨を避けるルート検索には使いません。
- 出典は[気象庁「雨雲の動き」](https://www.jma.go.jp/bosai/nowc/)です。観測画像を拡大・透過し、地図と合成します。時刻一覧は表示中に5分間隔で更新します。取得できない場合は直近の5分刻みの観測画像を最大3時刻分確認します。30分を超えたデータは表示しません。未取得や部分欠落は降雨なしを意味しません。配信元の仕様変更で利用できなくなる場合があります。
- 設定 → 各種パラメータ → 走行スタイルを自動学習 で切り替えます。旧版の減速G学習設定を引き継ぎます。BIKE走行が20分以上の場合、直近20分の各分で、信頼できるバンク角と減速Gの持続したピークを別々に集計します。有効なデータがある分が3つ以上の項目だけ、STOP時にピークの平均と従来設定の中間値を保存します。次回から適用します。
- 開発者モードの「カーブ進入速度を音声案内」は初期値OFFです。BIKEとCARで個別に記憶します。長い直線の次のカーブ入口80〜130m手前で、設定バンク角と推定半径に相当する計算値を1回読み上げます。CARの計算角は20°固定です。交差点案内、停止・踏切案内、ブレーキポイント、位置精度の条件で抑制します。走行の推奨速度や法定速度を示す機能ではありません。LogViewer再生ではこの音声を使いません。

## 0.2.32 · Log保存・保存先・BIKEの背景

設定の「Log保存」は起動時ONです。OFFでは計測と案内は続きますが、通常ログ・詳細ログ・自動ZIPを作成しません。START前に切り替えてください。

対応ブラウザでは「保存先」で書き込み可能なフォルダを選択します。STOP時にその直下に BL年月日_時分秒_BIKE.zip または _CAR.zip を作成し、読み戻して照合します。同名のZIPには連番を付けます。詳細ログを有効にしたBIKEでは同じZIPに detail.csv が含まれます。ブラウザ内の走行履歴も残ります。ブラウザ内のログを削除しても、保存先に出力したZIPは残ります。

許可が切れた場合は「書き込みを許可」または「保存先」で再設定し、LogViewerのログ一覧から「保存先にZIP保存」で再試行できます。「標準フォルダに戻す」で自動出力を解除します。フォルダ指定に対応していない場合はログ一覧の「ZIP」を使用してください。ページを閉じる前に保存完了を確認してください。ページ終了時の自動ZIP生成は保証されません。

BIKEのメーターと案内中の小窓には、速度で移動する雲と沿道の景色を表示します。表示用の移動距離は走行ログに影響しません。

## 0.2.31 · CAR dial and driving orientation

CARの案内図小窓でも車体・G・速度を表示。停車中にメーターをタップすると、GPSとセンサーで静止を確認して基準を取り直します。直近10秒の軌跡、過去の分布、48方向のピークは走行中の表示用です。BIKE待機時の速度に現在地のGPSを利用します。走行画面の手動横向き指定は目的地検索にも適用します。

## 0.2.30 · Riding display and stop notices

Settings → Web固有の設定 → 走行画面の向き rotates the riding panel and BIKE/CAR sensor axes when the browser stays portrait. Choose the side pointing up before START. Native landscape takes precedence. Settings and LogViewer retain browser orientation. BIKE navigation shows current GPS speed on the map in junction-primary and expanded modes. If GPS course is missing, usable displacement between accurate moving fixes can supply heading.

Matched stop distances remain visible separately from turn geometry. The feed generator retains distinct inbound coordinates, including multiple approaches at one intersection. Changes to baseline coverage require a successful feed build and client refresh. Nearby OSM stop geometry is supplemented independently, with same-direction duplicates suppressed. A sign slightly off the route requires corroboration from its inbound point on the actual route. The traffic settings show last-trip aggregate observations for the current session. A speech start does not confirm audible output.

## 0.2.29 · CAR G and replay

Choose CAR with GPS enabled. Secure the phone, press START while parked and keep still for at least one second. Grant motion access for G measurements. Without it, GPS and navigation remain available. Use the 180° mount setting before START when necessary. Rotation invalidates the reference. Verify signs on the intended device and mount.

The display uses three-sample means, signed peak values and a ten-second trail. Logs include unsmoothed forward and right G at the Web recording cadence. The ZIP adds car_g.csv when readings exist. LogViewer aligns native CAR samples with GPS time and plots both axes with speed. Missing G leaves the GPS view available. A GPS-only log cannot recover past accelerations.

The BIKE standby preview includes the unpublished 0.2.28 gyro and gravity correction with a 100 ms display interval. It remains independent of ride calibration.

## 0.2.27 · Automatic updates

The installed app checks at launch, on return to the foreground, on reconnect and every 30 minutes in the foreground. App activation and reload wait until the page is idle, with no active ride, pending log writes, open dialogs or destination input. The manual recovery page remains available.

The daily Japan traffic workflow checks the official JARTIC catalog and publishes regional changes on the traffic-feed branch after processing all 47 archives. Devices check the small catalog when idle, up to once per six hours per session, and verify changed files on demand. Unchanged regions keep their cache keys. The October 2026 snapshot remains the baseline. The OSM supplement and manual imports are independent of the JARTIC feed. Previously saved tiles can be used when offline, subject to browser storage limits.

## 0.2.26 · Automatic traffic coverage in Japan

START loads regional files for the current location and prefetches the active route, including border crossings. Rerouting changes the queue. A 2 km search window selects intersecting 1/8-degree grid files, so a download can include roads outside the search area. Up to 128 files are reused via Cache Storage when available. The automatic downloads contain no ride logs. A saved manual pack is optional. The settings include controls to disable downloads and clear traffic data.

Source for jp202610 and jpref202610: BikeLogger processed all 47 prefecture archives of [交通規制情報, October 2026](https://www.jartic.or.jp/service/opendata/) from 公益財団法人日本道路交通情報センター. Only selected k_2.1 records with supported conditions and geometry are included. Missing inbound directions, vehicle exclusions and time conditions limit coverage. In jpref202610, additional vehicle conditions are advisory only, displayed in gray and announced as reference values. The files are snapshots. Updates require a data release.

The separate [osm202612](osm202612) collection supplements gaps in Chubu and Tohoku. © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), processed from [Geofabrik](https://download.geofabrik.de/asia/japan.html) extracts by BikeLogger. This derived database is made available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) in the repository. It includes selected speed lines, crossings and directed stops. Both collections use base64-encoded gzip files of big-endian records decoded in traffic-core.js. Optional live Overpass supplementation in Japan is off by default.

Coverage and position matching are incomplete. A missing indicator does not mean unrestricted travel. Obey actual signs and signals.

## 0.2.25 · Traffic display and voice guidance

In Settings → 交通規制（試験）, load a processed Japanese regulation pack (BLTR1, including approach traces for non-navigation use). It stays on the device. This version does not download prefecture ZIPs. The speed sign and two voice switches are independent. The first confirmed speed is silent. A changed limit needs two agreeing fixes. No default legal limit is inferred.

The Android 0.5.2 stop/rail alert uses speed, the configured deceleration bounded to 0.05–0.20 G, a one-second lead, and an accuracy allowance. Route lookahead is 250 m. Outside navigation, two matching inbound fixes are needed. Voice starts only after a match and may be late or absent. BIKE brake learning uses sustained peaks in at least three minutes of the last twenty minutes and applies only on STOP. Always follow actual signs, signals and conditions. This experimental feature cannot determine a safe braking point.

## 0.2.24 · Standby map and LogViewer

Before START, the controls overlay the current-location map. LogViewer opens the latest saved browser ride paused. ログ選択 opens the system file picker directly. KML・管理 lists browser rides for replay, export and deletion. The browser controls the starting folder. Use the map button to select a layer, pinch to zoom and double-click to recenter.

## 0.2.23 · Android navigation placement

During guidance, the map fills the panel. Controls overlay the map, with a two-line remaining distance and ETA at bottom left. The tracked vehicle sits at 30% of the map width. The route overview button fits the route, and ◎ restores GPS tracking. Normal non-navigation tracking is unchanged.

## 0.2.22 · Departure weather

Optional Japanese departure forecast for BIKE and CAR, off by default. When enabled with GPS, the first usable start fix within 65 seconds sends latitude and longitude rounded to two decimals once to [Open-Meteo](https://open-meteo.com/). No track, account or device ID is included. The settings panel shows the summary. Low priority speech waits for departure, BIKE ZERO and a gap in navigation guidance. No forecast is fetched by idle, preview, demo or replay. No retries on network failure.

Weather data by [Open-Meteo](https://open-meteo.com/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), summarized into Japanese from numeric current and hourly data. The public endpoint is for non-commercial use.

## 0.2.21 · Clear the map

Measurement details now live exclusively in diagnostics. Version, offline status and update controls are in settings. Navigation distance, ETA and attribution remain visible.

## 0.2.20 · Idle tilt and roadbook layout

The idle BIKE instrument uses screen-aligned gravity for visual feedback only. Existing idle GPS follows the current position with permission. Recording and ZERO still start separately. In portrait the primary roadbook and controls share the top half. During guidance with the roadbook visible the map keeps the tracked marker centered and places the inset clear of it. Measurement details remain in diagnostics.

## 0.2.19 · Short bends

A single GPS interval can now support a sign vote when the gyro and bank sustain the turn for at least 0.65 s, with consistent lean estimates from both GPS and gyro yaw. The existing minimum vote counts, direction balance and observation time still apply.

## 0.2.18 · Roll axis and battery

BIKE with or without a route can now use steady bends for sign verification. A recent coherent roll axis, matching GPS and gyro yaw, stable bank and plausible speed/lean are required for the extra votes. Minimum six votes spanning eight seconds with two in each direction remain required. The diagnostics display counts accepted intervals, not distinct bends. Straight or one-sided rides may still finish unverified.

Optional automatic ECO releases the screen wake lock during recording on supported devices at or below 30% while unplugged. Charging or ending recording restores the manual mode. The default is off because browsers may suspend recording with the display off.

## 0.2.17 · Larger WEB launcher badge

The blue motorcycle icon now has a much larger WEB word positioned within the circular icon safe area. The manifest and Apple home-screen title use BikeLogger, without the truncated Web suffix. Updated resource paths avoid reusing the original icon URLs; installation start URL, scope and local ride data are unchanged. Installed launcher labels and artwork may update asynchronously under OS/browser control. Do not clear site storage or uninstall before backing up rides.

## 0.2.16 · One compressed ZIP per ride

The LogViewer log list has a single ZIP export (ZIP（詳細） when diagnostics were recorded), KML and delete; standalone CSV and detail CSV buttons are removed. A lossless ZIP contains info.csv, GPS/BANK compatibility streams, the original Web combined normal log as web.csv and, when enabled, Web raw diagnostic data as detail.csv. No detail rows are changed or thinned. GPS-free stationary BIKE tests and Web CAR GPS logs can be exported; native Android BIKE replay requires recorded GPS and only the supported native columns. No CAR G is fabricated. Current Play-production Android minimal archives contain only info/GPS/BANK (and CAR G for CAR), so Web detail.csv is explicitly a Web diagnostic member. Existing stored rides and old CSV imports remain compatible.

Compression uses local DEFLATE where provided by the browser, stored ZIP fallback otherwise; no network upload, no independent diagnostic file and no automatic deletion of stored logs. The recording still checkpoints IndexedDB chunks, and creates the ZIP on explicit export after STOP. Large ZIP imports read only selected GPS/BANK/Web replay members, not the high-rate detail stream. The existing replay-data size limits remain. A synthetic 216,000-row, 60 Hz / 60-minute diagnostic archive (over 32 MiB uncompressed), CRC, legacy codec fallback, zero-GPS BIKE, CAR, existing-log export and re-import are regression-tested; actual device duration, quota and memory depend on the browser.

## 0.2.15 · Saved LogViewer replay fix

Saved Web ride summaries contain a numeric GPS fix count named points, while imported Android ZIP logs supply an array named points. The replay loader now distinguishes the two and parses the saved CSV rows for Web rides, including those with zero GPS fixes. No stored data or recording format changes. Regression tests exercise the actual log-list and playback buttons for saved BIKE and CAR logs, legacy rows, native ZIPs, pause/resume, restart and stop.

## 0.2.14 · Web launcher artwork

Web has its own blue voxel motorcycle icon with a WEB badge. Both Android and iOS home-screen icon resources and the browser favicon are now provided as local PNG files, including a maskable icon. The visible installation name is BikeLogger Web; the existing start URL, scope, display mode and stored rides are unchanged. Existing launcher shortcuts may retain their previous icon until their host updates it. Back up logs before removing or clearing an installed app.

## 0.2.13 · CAR navigation and GPS logging

Select Car in Settings. The native Valhalla automobile profile (auto) is used for preview, START, reroute, waypoint and CAR CSV replay; the motorcycle-only curvy option is unavailable in CAR and falls back to standard. A vehicle switch discards the other profile's cached shape, retains the destination and recalculates with the correct profile. Both vehicles share search, crosshair and long press, route/history editing, map, junction/route-centreline R cards, ETA, turn/arrival speech and optional traffic-data reference cues. CAR has an independent junction-primary preference (default ON, matching Android); the compact car panel shows measured GPS speed and a G-unavailable label. The generic car marker is Canvas artwork, not a leaned motorcycle. The CAR B experiment and passive BANK/G-dependent radius/voice remain unavailable.

CAR START requires GPS ON but can wait for GPS without sensor permission. It saves the existing normal CSV format with mode CAR GPS and blank BANK/G fields and supports local KML and speed-only LogViewer replay; Android CAR G measurement, detailed IMU log, native CAR ZIP exchange and CAR-specific B parameters remain unported. No simulated G is shown in actual navigation. The shared GPS map now copies the track sample before updating duplicate-position track timestamps so stationary fixes still reach navigation arrival logic. The BIKE measurement filter is unchanged. Synthetic DOM/navigation tests and native profile payload tests cover both modes, preview cache, independent roadbook, GPS-only lifecycle, repeat-position arrival and replay. Headless Chromium could not launch in the current environment; real browser layout/device tests and public routing availability remain necessary.

## 0.2.12 · BIKE departure ZERO protection

After a genuine one-second stationary ZERO, the Web estimator follows gyro gravity between successive still poses until GPS departure, instead of applying stationary accelerometer correction based on a possibly stale parked GPS fix. A repeat automatic ZERO requires agreement within 3 degrees with gyro-propagated gravity. This is a conservative Web-specific safeguard, not a change to the original Android T04/T05 estimator after departure. A real stand lift is accepted when the gyro-tracked pose agrees; missing IMU continuity clears the agreement check until a new valid stationary ZERO. Manual ZERO remains available when parked. The first provisional ZERO and T07 ride-first handling are unchanged. Detailed logs record `t04_start_guard` and rejected ZERO candidates including their angular discrepancy; the output is not clamped to zero and the trusted-axis/peak conditions are unchanged.

Synthetic regressions cover stale GPS at launch, sustained translation with quiet gyro, real stand lift, and normal observer restoration. Historical 0.2.9 detailed-log replay reproduces the old estimator; the startup-only gravity safeguard changes the first four seconds after GPS departure by at most about 0.23 degrees in the two supplied logs. Those logs have no independent vehicle angle reference, so a field retest is required; the new threshold is provisional. No private ride log is included.

## 0.2.11 · BIKE LogViewer ZIP/CSV interchange

LogViewer's log-selection panel can open a locally selected Android BIKE ZIP or Web normal CSV directly, without copying it into saved ride history, changing its original file, or sending it to a server. KML export of an opened file is available from KML / management. Android GPS and BANK streams are read using the BikeLoggerGpsReplayLog header/monotonicity/size rules. Sensor-relative BANK times are aligned to GPS wall-relative times using GPS time_ms/elapsed_us anchor pairs; negative pre-sensor sentinel is excluded. The original separate sample cadence is preserved for the BANK graph, and actual GPS fixes alone drive replay NAV and route position. Android left-positive BANK is converted once into Web right-positive internal representation. Native 0.65 display / 0.60 graph confidence gates, two-second sample expiry, and missing-value handling are retained. BIKE native ZIP has no forward-G stream; it is left blank, not estimated.

Saved Web logs now have an Android-compatible ZIP archive export: info.csv, gps.csv, bank.csv, plus original combined Web rows as web.csv (ZIP32 stored entries, with CRC). Normal CSV keeps the existing first 22 columns and appends GPS fix identity, sensor-relative fix time, GPS heading/speed and BANK confidence. Export uses distinct recorded GPS identities when available, otherwise uses changed positions and approximate CSV row times with explicit confirmation and metadata. Not every received fix is guaranteed to be in the normal CSV; this is a conversion, not an identical native recording. At least two GPS fixes are needed for Android replay. Existing CSV/KML export and detailed logs are unchanged. The native app can select the resulting ZIP by file picker; actual Android acceptance has not yet been field-tested.

The ZIP decoder supports stored/DEFLATE entries including Java data descriptors, validates central/local headers, CRC and item/size limits, skips unknown diagnostic streams, rejects encrypted/multi-part/ZIP64 archives. The bundled pako 1.0.11 inflate modules (MIT/Zlib, pako-LICENSE.txt) make offline import possible without depending on a platform DecompressionStream or network CDN. 64 MiB archive, 32 MiB decoded allowlisted contents, native GPS/BANK sample ceilings. CAR ZIP and older raw Android IMU CSV are not supported yet. All parsing/ZIP conversion tests use synthetic fixtures. Real Android/iPhone device/file-picker/speech and native Android app replay still require verification.

## 0.2.10 · Android traffic regulations trial

Ported the Android 0.5.0 trial's TrafficIndex and MainActivity matching: speed line/zone match (two consecutive accurate GPS fixes, one unique value), 120 m route look-ahead, direction, roadbook symbols and non-navigation approach chains stopping at the first branch. Stop/rail warnings and independent roadbook integrate without changing the sensor recorder. Speed sign persists at the same location when stopped; invalid/stale GPS, ambiguity and STOP clear it. Speech uses the native cautious wording and speed-dependent window. Urgent junction and existing experimental B cues take priority over traffic, then R. The native trial does not yet announce a new speed limit or implement traffic-specific B timing, so neither is invented here.

Japan: import Android's locally processed traffic_shizuoka.gz and traffic_approaches.bin (or one BLTR1 pack) from Settings. The two files are compatible with the referenced Android trial; data is kept in IndexedDB on this device only, not hosted by Pages, and can be deleted. No automatic JARTIC download or nationwide JavaScript CSV/ZIP conversion yet. The source trial data is Shizuoka, October 2026. The region selection uses the native coarse Japanese geographic bounding box. Overseas outside it: OSM Overpass fetches only current-position 2 km requests while recording, at most once/minute, with local in-memory cache, 15 min TTL, no private log upload. Only unambiguous numeric speed limits (mph converted) and direction-tagged stop nodes or road-connected railway crossings are used; unsupported/ambiguous values remain hidden. Browser CORS, service availability, coverage and device storage require real-world verification. Do not use as proof of a regulation; follow signs/signals. No inferred legal speeds, traffic-specific B, replay traffic or speed-limit speech in this release. Tests use synthetic matching fixtures and exact native binary decoding; no actual dataset is included in this repository.

## 0.2.9 · Route-centreline R and experimental B-point

Ported Android RouteCurves / InlineNavigator mountain-bend model: distance-resampled 30/50/75 m chords, junction exclusion, consistent signed samples, local median R and road-sign rounding; only the first bend after a confirmed extended straight speaks R approximately 2–2.5 seconds before entry. A separate R card with the real road shape is armed within 5 seconds and held through a bend. R and intersection cards coexist; no invented map geometry. R preview is also available during LogViewer NAV. Curve scan is bounded to the first 3200 km of a route.

The optional, default-OFF B experiment follows the native bank-equivalent radius model, deceleration, reaction and reserve settings, fixed anchor and 100/50 m countdown with GPS accuracy/route-match and braking gates. It is a reference point only, NOT a speed limit, safe-speed advisory, or an instruction to brake. B and R speech are suppressed near junctions (300 m); stale GPS, STOP and route loss clear the cards. Developer speed speech and style learning were added in 0.2.33. Road-width lookup remains unported. Existing passive R and recorded sensor/CSV are unchanged.

The detail log has no fixed ride-duration cap: 600-row local chunks and a 36,000-row *unwritten* buffer. Storage availability and full-file export memory still limit practical length. Tests cover 216,000 samples at 60 Hz (60 minutes), geometry/exclusion/first-bend speech, B priority and accuracy, live card coexistence and replay. Real device GPS, rendering and sound need field verification.

## 0.2.8 · Native LogViewer bank view and navigation replay

Replay tire/road geometry follows Android BikeLoggerNavLeanMeterView: sky and ground colors, ground filled to bottom, black left-top signed bank (Android left-positive; source CSV still right-positive), ±55° visual clamp, elliptical support keeping the tire contact at the fixed ground point. The live BANK display and recorded values are unchanged. Portrait/landscape panel sizes match native, subject to available view height.

LogViewer NAV now defaults OFF per log. When enabled by the user, the recorded position and log endpoint (or selected registered goal) are sent to Valhalla for initial route calculation; no entire log or live GPS is sent. Independent tracker and roadbook use only recorded fixes. Graph scrub and STOP clear the route; play recalculates once. Replay disables off-route rerouting, and arrival/failure does not stop playback. Voice switch plays navigation cues only during playback; no queued stale speech at accelerated playback. Still missing native ZIP import, native separate GPS timing, route-based R/braking, supplemental junction roads/traffic. Screen rotation/device and external routing/TTS tests remain necessary.

## 0.2.7 · Intersection roadbook

Ported the native fixed inbound-up junction card, visible for the next known maneuver regardless of distance. Actual OSM/GSI map tiles at zoom 16 are aligned under the Valhalla blue route in the same 273 m coordinate frame (only within 2.5 km of the maneuver, no prefetch). Settings offer OSM, GSI standard and GSI aerial. GSI aerial uses the native ink-opacity mask when cross-origin standard tiles can be read; otherwise the aerial image remains without the ink overlay. Actual tile-source attribution is shown. Outside supported areas or on GSI tile failure, use OSM; if no raster is available, real route shape is still drawn and labeled. The GPS-projected BIKE marker uses the native bank artwork, fixed roadbook orientation and route direction, and is hidden off the view or when the fix is unreliable.

The roadbook appears lower right while the BIKE gauge is primary. Tap it or swipe the instrument to swap the main roadbook and compact bank view; tap the main roadbook to return, and remember the BIKE preference. Distance/angle badges and final G approach use the Android layout. ETA remains separate; stale GPS, reroute and STOP clear the diagram. Live map gestures, long-press destination selection, STOP and tire ZERO remain distinct. No changes to sensor, route calculation, or speech logic; the roadbook position uses the existing GPS route projection (Android's separate marker predictor/animation and supplemental Overpass vector roads/traffic symbols are not yet ported).

`node test-junction.cjs` checks fixed orientation, raster/route alignment in rectangular views, GSI ink math, bounded tile requests, fallback and final G. `node test-ui.cjs` exercises a simulated route through actual navigation controller, the two instrument pages/swipe, stale GPS, ECO, STOP and preserved settings. Real road/Android/iPhone rendering and external raster provider behavior still need device verification.

## 0.2.6 · Two map destination selection methods

Keep the red center crosshair and its existing button. A 550 ms long press also selects the exact touched map coordinate, with the same destination/waypoint controls. The pre-START live BIKE map opens the search dialog on long press, matching the native map entry point. Drag, pinch, canceled pointers and active recording do not select a destination. Screen coordinate conversion accounts for heading-up and inverted mounting. No change to sensor or logging logic.

## 0.2.5 · BIKE route planning and basic navigation

Ported the native route profiles, avoidance options, explicit Photon query (q only), route search candidate ranking, Valhalla motorcycle route request and polyline6 decoding, at most nine waypoints, route order by tap, recent destinations, named routes and memory points. A route can be previewed before START or recording can begin while waiting for GPS/routing. Actual road geometry only; no straight-line substitute. The route list and preferences remain local. STOP clears the current plan while saved routes/history are retained.

Inline navigation reads the existing GPS fixes: road-segment projection, native waypoint and goal gates, distance guidance/final-turn voice, confirmed reroute with throttling, and a small inbound-up real route-shape junction diagram. Reaching a goal or routing failure never stops the ride. Native OSM street-block arrival, nearby Overpass search, detailed intersection side roads, route curve/brake guidance, replay NAV, and full native ZIP remain unported. CAR remains a display preview. GPS and motion permission, sampling and browser TTS are not equivalent to native.

Search is explicit, no keystroke requests. Photon receives the search term; Valhalla receives the origin, stops, goal, and route preferences; no diagnostic ride log is uploaded. Evaluation only: shared public demo endpoints have no availability guarantee, and may limit or deny cross-origin requests. Valhalla requests carry `X-Client-Id: robot-jp.com/BikeLogger-Web`; before widespread rollout confirm the public server operator's requested notification and production endpoint capacity (https://valhalla.github.io/valhalla/start/introduction/). Photon is for occasional search; no anonymous routing or synthetic-road fallback. The app remains usable for logging if these servers fail.

`node test-nav.cjs` checks the native route conditions, encoded shape, road-stop mapping, projection, final cues, off-route and arrival gates. DOM tests cover route edit, reserved START and STOP. Actual online navigation and iPhone testing remain necessary.

## 0.2.4 · Safe update path

If an older service worker retains the previous cached UI, open [update.html](https://bikelogger.github.io/update.html). Stop all rides and confirm saving has finished, then select the update button. The network-only recovery page checks for a newly installed worker, activates it explicitly, waits for activation, and opens the app. It does not remove localStorage or IndexedDB ride logs or preferences. Other tabs are not automatically reloaded. New releases also provide the update action in settings and on the map footer when an update is waiting. Pull-to-refresh is not required.

`node test-update.cjs` covers worker messaging, recovery, and active/unsaved-ride guards.

## 0.2.3 · BIKE map and replay

Opening progresses without a tap; original engine audio starts immediately when autoplay is allowed, otherwise the animation is silent. No developer tap counter is displayed; only the final toggle is confirmed.

The BIKE live GPS map supports native-style heading-up/north-up, zoom, recenter, and OSM/GSI standard maps. The LogViewer displays the recorded track with a moving distance-window BANK/speed graph matching the visible map width (40–4000 m); no-GPS records retain a time window. Replay also offers GSI aerial photos. Outside supported Japanese regions/zoom levels, the map falls back to OSM. Only visible tiles are fetched, with bounded concurrency and normal browser HTTP caching. Map providers receive tile requests (which reveal the displayed area); CSV and KML remain local. Offline map tiles are not guaranteed, but trace drawing and measurement do not depend on tile downloads.

BIKE non-navigation estimated R uses the native speed/lean estimate and two consistent fixes. R speech is separately configurable, requires verified BANK plus genuinely corroborating GPS turns, and avoids repeated announcements. Precision and sensor sampling are unchanged. KML export includes the recorded path or individual points. Native ZIP, navigation, weather and CAR measurement are still outstanding.

Regression: `node test-map.cjs`, `node test-radius.cjs`, and the previous tests; real mobile/browser and road validation remains necessary.

## 0.2.2 · Android startup and voice flow

The identical Android portrait and landscape opening assets, bike pose #2 and engine MP3 are bundled for offline use. The bike crosses the screen in 2954 ms. If browser autoplay is blocked, tap once on the opening to start the audio and animation. Engine sound credit: u_xg7ssi08yr / Pixabay (same attribution as Android).

Seven version taps switch developer mode both ON and OFF; the detail-log choice is retained. STOP stays on the driving screen and LogViewer opens only when explicitly selected. Japanese speech and matching notices cover START, final departure ZERO, post-departure manual ZERO, verified roll axis, STOP and actual save outcome. Max BANK voice ports the native winding-section detector with independent GPS-course corroboration; stationary tilting does not trigger it. Speech uses the browser/OS Japanese TTS, volume and enable toggle; voice availability, Bluetooth routing and autoplay depend on the browser. Native navigation/R/weather speech, language selection and audio focus/ducking are not yet ported.

## 0.2.1 · Android UI-first alignment

The layout now follows the Android 0.5.0 Compose screens. Portrait has a fixed 200px instrument, 54px control bar and the remaining space for the map/preparation panel; landscape uses an instrument/control column and a map column. BIKE artwork and ground-contact geometry follow BankAngleDisplay. CAR49's original vector car and isotropic G dial are a selectable **display preview**, with a labeled demo, not a real CAR recorder. Switching vehicles by swiping or settings is allowed only before START. The CAR START control is disabled until the actual CAR estimator is ported.

Settings are grouped in Android's order, including the map/nav/audio/log options. Unsupported features are disabled, not simulated as functioning. The LogViewer has the native-style log selection/management, voice/NAV/map row, replay meter/map area, graph and 1×/4×/16× controls. Replay still uses the time-window graph; the live base map, map-synchronized graph, ZIP/KML and nav are unimplemented. ECO changes the map panel and screen wake-lock policy; browser background sensing cannot be guaranteed. Night is independent.

The application continues to use the previous BIKE estimator and log format. `node test-ui.cjs` tests DOM wiring and guardrails with simulated elements; actual rendered mobile-browser validation is still necessary.

## 0.2.0 · Android BIKE session parity

Android internal release 0.5.0 at `790b8e82eb632426a0acf20d54e47274ca88029f` is the reference, not a new Web-specific product specification. See [ANDROID_PARITY.md](ANDROID_PARITY.md) for the source-to-Web mapping, tests, and remaining differences.

START records before a physically accepted ZERO. The first valid gravity is provisional, one-second stillness updates ZERO before departure, two credible GPS fixes at 3 km/h or one at 10 km/h freeze it, and T07 may establish a provisional reference from straight riding. Manual ZERO requires a fresh stable window and safe parked conditions. Trusted MAX requires verified BANK and fresh GPS at 15 km/h or higher, as in Android. A missing or delayed gyro callback is logged and a subsequent valid callback resumes estimation without a forced ZERO or STOP. A hidden page does not STOP; browser suspension can prevent sensor delivery, and it cannot emulate Android's foreground service.

Normal and diagnostic logs are separated in local IndexedDB, with 30-second checkpoint/flush and additional bounded chunk writes. The normal combined CSV retains the old leading 16 columns and adds ZERO status, count, freeze and visibility. Non-debug BANK records follow the native 1-second/0.5-degree change/10 Hz cadence; stop thinning follows 3 stationary fixes and 2 moving fixes or 10 km/h. Old summaries remain readable. This is not the Android multi-CSV ZIP format. Browser storage errors and gaps remain visible. Do not interpret a resumed record as continuous sensor data across a background suspension.

## 0.1.9 · Long diagnostic sessions

Removed the silent 36,000-sample session cutoff (about ten minutes at 60 Hz). Diagnostic samples are written in chunks to IndexedDB, also flushed approximately every five seconds and on STOP. The screen shows captured and saved counts, and warns if browser storage fails or the 36,000-row *unwritten* safety buffer fills. Completed diagnostic CSVs can be downloaded after reloading, while browser storage is retained. No sensor data leaves the device.

The additional `record_event,event_reason` fields mark manual STOP, visibility/page shutdown, sensor gaps/timeouts, missing gyro, out-of-range estimates and manual ZERO; samples after entering the lost state are also captured. The estimator is unchanged from 0.1.8. Hiding the page still stops recording; sudden browser/process termination may lose the most recent uncommitted rows. Browser storage is finite; export valuable logs.

`node test-detail-store.cjs` checks order, persistence, long sessions, fallback and errors.

## 0.1.8 · Android BANK algorithm port (first stage)

The active Web BANK core now translates the Android internal 0.5.0 release (2026-12-20) rather than independently tuning the old Web filter. The numerical source is the Android T04/T05 implementation at revision 790b8e82.

- `BikeLoggerMotionGravity`: exact gyro integration, gyro-stabilized 50 ms ACC bins, 0.95 s quality window, GPS freshness/accuracy and low-yaw coasting gates, stopped gravity and signed-forward compensation.
- `BikeLoggerAdaptiveGravity`: turn-gated roll-axis PCA, 45 s window, distinct GPS turn intervals, both left and right votes, sign verification and axis freeze.
- `BikeLoggerRideAxisLearner`: 20/30/45 s disjoint PCA windows, independent orientation (yaw removal only), GPS sign votes, conflicting-axis rejection.
- `BikeLoggerT04Fusion`: 2 s GPS/gyro straight evidence, verified-axis-only offset learning (max 1 degree/fix and 12 degrees total), 2 degrees/s applied-offset limit, offset held through turns, T04/RIDE source transition.

Platform differences are deliberate: Web timers use monotonic seconds, gyro input is converted from degrees/s to radians/s; data is not resampled. Browser deviceorientation replaces GAME_ROTATION_VECTOR for independent yaw rejection, and the T05 candidate remains unverified if that observation is missing. T04 uses its inertial up as a yaw-projection fallback. GPS heading is used when present; otherwise only a sufficiently accurate prior position segment is used. The Web one-second startup calibration, bench-only no-GPS stationary recovery, and three-axis gyro bias trim remain. The physical forward sign is separately validated by GPS speed changes before turn compensation; this avoids allowing an unsigned/unverified mounting axis to correct gravity. The original Android legacy C/T02 fallback engines, Android platform roll correction, T07 moving-start zero, and full CAR G engine are not yet ported. This is a staged port, not byte-identical Kotlin execution.

Japanese UI: 「軸学習中（仮）」 until an axis is verified; axis confirmation needs real left/right turns, not just elapsed time. Detail CSV now includes GPS fix ID/time/heading and source, independent up, axis confidence and verification, T05 status, straight evidence, offset and gravity quality. Private logs are not included in this repository.

Run `node test.cjs` and `node test-android-bank.cjs` for Web integration and translated Android regression tests. Run `node replay-android.cjs path/to/detail.csv` to replay the new core locally. Historical CSV lacks the exact GPS heading/fix timestamps and independent rotation observation; historical replay is approximate, and cannot verify T05. `replay-detail.cjs` remains the old Web 0.1.6 comparison. Real Android/iPhone validation and paired Android-vs-Web numerical validation remain needed.

## 0.1.7 · Ground display direction

The riding display keeps the tire fixed and rotates the road opposite to the signed bank angle. Right bank makes the road rise toward the right; left bank makes it rise toward the left. The estimator, left/right maxima, CSV angle sign and replay graph are unchanged. Detailed CSV appends app_version; filter_version remains 0.1.6 because the filter is unchanged.

## 0.1.6 · Three-axis tilt and drift correction

DeviceMotion rotation rates are mapped as alpha=X, beta=Y, gamma=Z (distinct from DeviceOrientation Euler angles). The tilt filter tracks the 3-D gravity direction using exact incremental rotations, initialized by a stationary three-axis gyro bias measurement. A gentle acceleration-based correction is enabled only below 7 km/h with a fresh GPS speed; stronger correction is permitted after a stationary interval. Without a recent GPS fix, rest correction is permitted only before detected departure. At normal riding speed, the estimate remains gyro-based to avoid treating cornering acceleration as gravity. Long rides can still accumulate drift; GPS-assisted straight-line correction is not yet implemented.

詳細ログは開発者モード（設定一番下のバージョンを7回タップ）から利用できます。0.1.6では補正中の生データ、3軸バイアス、推定重力方向、補正モードも記録します。既存の列順を維持し、末尾に新しい列を追加しました。生のraw_gyro_alpha/beta/gammaはブラウザの値です。gyro_x/y/zは画面に合わせたXYZ軸、従来のgyro_alpha/beta/gamma列は従来の想定上の軸(Z/X/Y)の順で出力します。

Offline validation: `node test.cjs` includes three-axis, pitch change, vertical-axis rotation, bank recovery, and normal-speed cornering cases. To replay a detailed CSV without uploading it, run `node replay-detail.cjs path/to/detail.csv`. The older 0.1.5 CSV lacks full calibration bias and GPS freshness, so its replay is approximate. Actual phone and ride validation remains necessary.

## 0.1.4 · Landscape and fullscreen

For upside-down portrait phones that stay locked upright, enable 上下逆取付 in settings before measurement. This setting persists on this browser. Native 180° rotation is handled once.

Enable screen rotation before mounting the phone. Either landscape direction works. Tap 全画面 while parked to hide browser controls where supported. If fullscreen is unavailable, add the app to your home screen and launch it there. After departure the calibrated sensor axes stay fixed until manual recalibration or a new session.

GoldWingなどで縦向きの上下逆取付を使い、画面が逆さのままなら計測前に設定で「上下逆取付」をオンにします。

画面の自動回転を有効にし、横画面で「計測準備」または START を押してください。全画面は右側の「全画面」で切り替えます。端末の固定向きを変えたら停車してタイヤをタップし、再補正してください。

## 0.1.3 · Measurement preview and replay

Use 計測準備 to check motion and optional GPS without saving. START also works directly. Stand correction is experimental. It requires a stable left lean, a lift toward vertical and one second of stability with a recent stationary speed fix before departure. Check zero before riding. Mount the phone upright facing the rider. A and B show estimated peak acceleration and braking. The moving dot shows the current estimate, with full travel at ±0.35 g. Pitch, vibration and grade changes introduce error.

LogViewer → 再生 shows a moving 60-second window. Drag the graph, use the slider or change playback speed. CSV adds forward_g as column 16. Older records remain readable and lack this channel.

「計測準備」で保存せずにセンサーを確認できます。サイドスタンド補正は停止を示すGPS速度が必要です。起こした後は直立で0°を確認してください。ログ一覧の「再生」で左右にグラフを動かせます。

## BIKE dashboard

Tap the tire while stationary to recalibrate. Use MAP for the night theme and the gear for GPS settings. LogViewer lists local rides and exports CSV. Dashed controls mark unavailable features.

## First test

1. Open in Safari on iPhone or Chrome on Android over HTTPS. If installing on the home screen, launch from that icon online once. Wait for **圏外起動の準備完了** before testing offline.
2. While parked, hold the phone upright in portrait or landscape with the screen facing you. Tap START, grant motion and optional location access, then stay still for one second.
3. Tilt the top right and check that the right peak increases. Check the left side too. Tap STOP and open 走行ログ to export ZIP.

Keep the app visible. From 0.2.0, hiding it does not end the session, but the browser may suspend motion/GPS delivery. Estimates can drift and have not been validated on an iPhone or for riding decisions. Operate only while parked. The app stores logs locally in browser storage, which can be cleared or run out of space. CSV may include precise coordinates. Keep a ZIP backup and remove location data before sharing.

## 日本語

停車中に縦向きか横向きで固定し、START を押してモーションと必要に応じて位置情報を許可します。約1秒静止し、左右に傾けて最大値の方向を確認してください。0.2.0以降は画面非表示でも記録を終了しませんが、ブラウザがセンサー/GPSの取得を停止する場合があります。走行中の判断には使えません。ログはブラウザ内に保存し、アプリから送信しません。大事な記録は「走行ログ」から ZIP に保存してください。iPhone 実機の検証はこれからです。

## Contributing

Serve the repository root with `python3 -m http.server 8000` and visit http://localhost:8000/ on the same computer. For phones use HTTPS. Run `node test.cjs` for simulated motion tests. Bump the cache version in sw.js when changing assets. Issues and pull requests are welcome in Japanese or English. Include device, OS, browser and reproduction steps. Please omit real ride logs.

GPL-3.0. See [LICENSE](LICENSE).
