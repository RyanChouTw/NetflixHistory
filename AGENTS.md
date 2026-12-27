# 開發指引

先讀 [README](README.md)、[產品範圍](PRODUCT.md) 和 [決策索引](docs/ADR/README.md)。遵循上層共用開發規範。改變記錄條件、清單歸屬或既有資料處理方式前，先與 Ryan 確認。

- `content.js` 負責追蹤導覽與讀取標題。`background.js` 依序寫入清單。`library.js` 處理清單規則與預覽，`csv.js` 解析本機觀影記錄。`history.js` 共用資料驗證與網址規則。`popup.js` 負責清單與分頁操作。
- 介面文字同步更新英文和繁中資源。避免在日誌輸出影片資訊。勿將影片標題當作 HTML。
- 修正前先以隔離瀏覽器重現問題，加入回歸測試，再驗證修正。功能或修正完成後依共用規範更新 manifest 版本。

## 驗證

在 Ubuntu 專案根目錄執行。使用既有 Node.js 22、Prettier 3.10.1、ESLint 10.15.0 與共用 Playwright Test 1.64.1。格式化及 lint 工具須在 PATH 中。這些是開發工具，擴充功能執行時不載入它們。

```bash
prettier --check .
eslint .
node --test tests/*.test.cjs
NODE_PATH="$HOME/.npm-global/lib/node_modules" python3 ~/agent-rules/operations.py run netflix node tests/browser.cjs
```

瀏覽器測試透過共用 policy 與 Xvfb，在隔離設定檔載入未封裝的擴充功能。攔截測試頁請求並提供合成的 Netflix HTML。測試涵蓋雙語 Popup 和完整頁面、匯入預覽、收藏、刪除與到期、播放進度、封面失效、舊紀錄、分頁競爭、切換影片、寫入失敗和多視窗選擇。測試會控制分頁查詢順序與模擬儲存失敗。結果記在該次操作的 netflix/cron.log。網站相容性須另依 README 使用真實 Netflix 驗證。

執行程式位於 `src/`。發行時僅封裝 manifest、語系、manifest 指定的圖示和執行程式。未經明確同意不可刪除專案檔案。
