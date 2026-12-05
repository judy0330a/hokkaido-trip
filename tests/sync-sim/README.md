# 同步模擬測試

本機模擬 Firebase（`server.js`：REST、即時串流、ETag、伺服器時間），加上 Playwright 開出的多個獨立瀏覽器（每個等於一支手機）。
**這不是真實 Firebase，也不是真手機。**

執行（在 repo 根目錄）：

    node tests/sync-sim/run.js <報告名稱> [測試編號 ...]

報告會寫到 `docs/test-results/<報告名稱>.md`。每個測試都以「正確行為」為通過標準。
需要 `node`、`openssl`，以及可以 `require('playwright')` 的環境。

指定要測試的網站版本（預設是 repo 根目錄的 `index.html`）：

    SITE_DIR=/某個資料夾 SITE_LABEL="說明文字" node tests/sync-sim/run.js <報告名稱> [測試編號 ...]

例如測試正式部署版：`git archive origin/main | tar -x -C /tmp/prod`，然後讓 `SITE_DIR=/tmp/prod`（`R0B-5` 需要把 `tests/sync-sim/blank.html` 複製到相同的相對路徑）。

測試檔：`tests.js`（S 系列，1-0 基準）、`r0b.js`（R0-A、R0-B 止血驗證）、`r1.js`（救援頁 `rescue/rescue.html`；測其他版本時要把 `rescue/` 複製到 `SITE_DIR`）。
