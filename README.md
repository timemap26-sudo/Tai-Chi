# 太極推手

用 iPad 前鏡頭打太極拳、推手、對打的網頁 App：<https://timemap26-sudo.github.io/Tai-Chi/>

![預覽圖](share/og.jpg)

## 怎麼玩

用 Safari 打開網址，允許鏡頭，把 iPad 橫放立好，退後約兩公尺（兩人同一台約三公尺）。

| 模式 | 跟電腦 | 兩人同一台 | 連線 |
| --- | --- | --- | --- |
| 練拳（八式，逐式評分） | 跟老師練 | – | – |
| 推手（重心歸零失一分，先得三分） | 三種難度 | 隔空推手，或真人搭手由 App 當裁判 | 五位數房號 |
| 對打（60 秒一回合，三戰兩勝） | 三種難度 | 並排隔空對打 | 五位數房號 |

拳者會互相嗆聲，可在遊戲畫面左下角關掉。連線時可以開麥克風直接講話。

## 隱私

鏡頭影像只在裝置上辨識，不會上傳。連線時傳給對手的是骨架座標和分數；只有自己按下「開麥克風」才會傳聲音。牽線使用 PeerJS 的公開伺服器，之後兩台裝置直接連線，連不通時會經由它的中繼伺服器。

## 開發

純靜態網頁，沒有建置步驟。`main` 分支就是線上版本。

- 開本機伺服器：`python3 -m http.server 8123`
- 規則測試：`node tests/rules.mjs`
- 改了楷體標題或招式名稱後，重新抽字型：`python3 tests/font.py LXGWWenKai-Bold.ttf`
- 重做分享圖：`node tests/og.mjs http://localhost:8123`（需要 Playwright）

使用 [MediaPipe Pose Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker)（Apache 2.0）、[PeerJS](https://peerjs.com)（MIT）、霞鶩文楷（SIL OFL 1.1），授權文字放在各自的資料夾。
