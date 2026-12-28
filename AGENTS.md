# 開發指引

先讀 [README](README.md)、[產品範圍](PRODUCT.md) 和 [決策索引](docs/ADR/README.md)。遵循上層共用開發規範。改變記錄條件、清單歸屬或既有資料處理方式前，先與 Ryan 確認。

- `content.js` 負責追蹤導覽與讀取標題。`background.js` 依序寫入清單。`library.js` 處理清單規則與預覽，`csv.js` 解析本機觀影記錄。`history.js` 共用資料驗證與網址規則。`popup.js` 負責清單與分頁操作。
- 介面文字同步更新英文和繁中資源。避免在日誌輸出影片資訊。勿將影片標題當作 HTML。
- 修正前先以隔離瀏覽器重現問題，加入回歸測試，再驗證修正。功能或修正完成後依共用規範更新 manifest 版本。

## 驗證

在 WSL Ubuntu 的專案根目錄 `~/projects/hypertec/NetflixHistory` 執行。使用 Node.js 22 以上、Prettier 3.10.1、ESLint 10.15.0 與共用 Playwright Test 1.64.1。格式化及 lint 工具須在 PATH 中。這些是開發工具，擴充功能執行時不載入它們。

```bash
prettier --check .
eslint .
node --test tests/*.test.cjs
NODE_PATH="$HOME/.npm-global/lib/node_modules" python3 ~/agent-rules/operations.py run netflix node tests/browser.cjs
```

瀏覽器測試透過共用 policy 與 Xvfb，在隔離設定檔載入未封裝的擴充功能。攔截測試頁請求並提供合成的 Netflix HTML。測試涵蓋雙語 Popup 和完整頁面、匯入預覽、收藏、刪除與到期、播放進度、封面失效、舊紀錄、分頁競爭、切換影片、寫入失敗和多視窗選擇。測試會控制分頁查詢順序與模擬儲存失敗。結果記在該次操作的 netflix/cron.log。網站相容性須另依 README 使用真實 Netflix 驗證。

執行程式位於 `src/`。商店素材放在 `store/`，本機發布包與發布紀錄放在 `releases/`。兩者都不放入擴充功能套件。發行時僅封裝 manifest、語系、manifest 指定的圖示和執行程式。未經明確同意不可刪除專案檔案。

## 商店發布前檢查

1. 對照上次發布版本，逐項核對權限與資料流的差異。核對網頁記錄、使用者活動與網站內容。檢查播放頁記錄、本機 CSV、保留期限、官方作品頁查詢、圖片請求和搜尋連結。網站權限限於 www.netflix.com，確認未加入全站或瀏覽器歷史權限。
2. 檢查實際發布包的檔案及 SHA-256，確認與已驗證的 commit 相符。追查網路回應的用途，禁止執行遠端 JS 或 Wasm、混淆程式碼或封入私鑰。
3. 比對後台權限理由、公開資料使用情形及[英文政策](https://hypertec.tw/en/products/netflix-history/privacy/)和[繁中政策](https://hypertec.tw/zh/products/netflix-history/privacy/)。確認聯絡信箱 contact@hypertec.tw 已驗證及官方網址正確。
4. 送審前查詢現有審查狀態，合併已驗證且相關的修改。避免只為嘗試消除強化防護警告而重送版本。安全修正仍應及時處理。
5. [Verified Uploads](https://developer.chrome.com/docs/webstore/update#protect-package-updates) 以套件頁為準。啟用前確認公鑰與復原測試相符，啟用後只上傳簽署的 CRX。本專案使用獨立的 NetflixHistory 上傳金鑰，公鑰指紋為 SHA-256（SPKI DER）`b5db7a5649a9213dc97bf32c76e93de1832dc26c30b13c6e514d15178c24febb`。
6. 簽署時只將核對過的 ZIP 內容解壓到隔離目錄。用 Chrome 封裝 CRX3，透過受限的具名管道提供解密後的金鑰，不將明文私鑰寫入磁碟或日誌。核對簽章、上傳公鑰指紋、檔案清單和每個檔案的內容。將實際上傳的 CRX 雜湊與版號及 commit 一起記錄。
