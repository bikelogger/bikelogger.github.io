# BikeLogger Web

[Open the logger / 計測画面](https://bikelogger.github.io/)

Experimental motorcycle lean angle and GPS logger. The UI is in Japanese. No account, tracking SDK, map API or routing server. Navigation is outside this first release.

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
3. Tilt the top right and check that the right peak increases. Check the left side too. Tap STOP and open 走行ログ to export CSV.

Keep the app visible. Hiding it ends recording. Estimates can drift and have not been validated on an iPhone or for riding decisions. Operate only while parked. The app stores logs locally in browser storage, which can be cleared or run out of space. CSV may include precise coordinates. Keep a backup and remove location data before sharing.

## 日本語

停車中に縦向きか横向きで固定し、START を押してモーションと必要に応じて位置情報を許可します。約1秒静止し、左右に傾けて最大値の方向を確認してください。画面を隠すと記録が終了します。走行中の判断には使えません。ログはブラウザ内に保存し、アプリから送信しません。大事な記録は「走行ログ」から CSV に保存してください。iPhone 実機の検証はこれからです。

## Contributing

Serve the repository root with `python3 -m http.server 8000` and visit http://localhost:8000/ on the same computer. For phones use HTTPS. Run `node test.cjs` for simulated motion tests. Bump the cache version in sw.js when changing assets. Issues and pull requests are welcome in Japanese or English. Include device, OS, browser and reproduction steps. Please omit real ride logs.

GPL-3.0. See [LICENSE](LICENSE).
