# 同步模擬測試

本機模擬 Firebase（`server.js`：REST、即時串流、ETag、伺服器時間），加上 Playwright 開出的多個獨立瀏覽器（每個等於一支手機）。
**這不是真實 Firebase，也不是真手機。**

執行（在 repo 根目錄）：

    node tests/sync-sim/run.js <報告名稱> [測試編號 ...]

報告會寫到 `docs/test-results/<報告名稱>.md`。每個測試都以「正確行為」為通過標準。
需要 `node`、`openssl`，以及可以 `require('playwright')` 的環境。
