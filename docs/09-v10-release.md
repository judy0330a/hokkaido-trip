# v10 介面優化：正式發布紀錄與還原方式（2026-12-09）

- 正式網站：https://judy0330a.github.io/hokkaido-trip/
- 發布版本：commit 0b4342f（main，GitHub Pages 部署時間 2026-12-09T04:19:26Z）
- 發布前正式版：commit f330f42，備份分支 `backup/prod-2026-12-09-pre-v10`

## 發布前測試
- 測試網站關卡（env-test 25/25、同步模擬 ci-staging-gate 44/44）通過後才部署測試網站
- v10 實際操作測試 58/58：開發網站、測試網站、正式網站，WebKit 與 Chromium 各一次
- 正式網站唯讀檢查（verify-production）：iPhone Safari、Android Chrome 尺寸皆通過

## 資料
- v10 開啟時不改寫、不上傳任何既有資料（照片依景點 ID 在顯示時配對）。
- 只有「新增景點自動找照片」或「刪除照片」會寫入，第一次寫入前會在該手機存一份 `hk-backup-pre-v10`，可在 rescue/rescue.html 看到並下載。
- Firebase 正式資料的網址只存在使用者手機裡，這次無法從開發環境備份。

## 還原程式（不影響資料）
1. 把 main 退回發布前版本：`git push origin backup/prod-2026-12-09-pre-v10:main --force-with-lease=main:0b4342f`（若 main 之後又有新 commit，改用 `git revert`）。
2. 只換程式，不動 localStorage／Firebase；發布後新增的資料會保留。
3. 舊版會忽略 v10 新增的 `noimg` 欄位：刪除過照片的景點在舊版可能再次顯示照片，資料不會遺失。
4. 資料出問題時：App 內「💾 下載備份／📂 還原備份」，或 rescue/rescue.html。
