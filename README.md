# Netflix History Tracker

[Chrome Web Store](https://chromewebstore.google.com/detail/ebjickgblofmnfgekhhdhldpcnkfliio) · [English guide](https://hypertec.tw/en/products/netflix-history/) · [繁體中文介紹](https://hypertec.tw/zh/products/netflix-history/) · [Privacy / 隱私權](privacy-policy.md)

## English

Find recent Netflix titles from the Chrome toolbar. Open the full page to search, manage favorites, import a viewing activity CSV or change the default 100-entry limit. Playback position is a reference. Netflix controls where playback resumes.

The extension records a title when the player page identifies it, even if playback never starts. People sharing a Chrome profile share the list. Artwork and episode information may be requested from Netflix. History and CSV processing stay on the device.

To load the source, enable developer mode in Chrome Extensions, choose Load unpacked and select the repository root. Refresh any open Netflix tabs. The runtime lives in `src/`. No compilation or external runtime packages are required. The [store assets](store/) are reference images from an earlier version and are excluded from the extension package.

## 繁體中文

在 Chrome 工具列開啟最近造訪的 Netflix 影片。清單預設保留最近 100 筆紀錄，點擊播放按鈕或影片連結即可重新開啟。擴充功能會優先使用現有的 Netflix 播放分頁，其次使用其他 www.netflix.com 分頁，沒有合適的分頁才開新分頁。

## 安裝與驗證

1. 下載並解壓縮專案，或使用 Git 取得原始碼。擴充功能使用原生 JavaScript，不需要編譯或安裝套件。
2. 在 Chrome 開啟 `chrome://extensions`，啟用開發人員模式，選擇「載入未封裝項目」，指定包含 `manifest.json` 的根目錄。已安裝的開發版請在原位置重新載入，並重新整理已開啟的 Netflix 分頁。
3. 在 www.netflix.com 進入影片播放頁，等待標題載入。從工具列開啟清單，確認標題、日期及最近一筆的標記。再開啟另一部影片後回到第一部，確認第一部移至頂端且只有一筆。
4. 點選清單內的播放按鈕，確認正確的視窗和分頁開啟該片。實際播放及續播位置由 Netflix 控制。

## 使用清單

在彈窗輸入片名、季數或集名即可搜尋。按愛心加入獨立收藏，再按一次取消收藏。觀看紀錄可逐筆刪除。清除全部、調整保留設定與匯入請先按「完整頁面」。刪除只影響本機，保留收藏的影片資訊，不保留對應觀看時間與進度。

- 可保留 100、500 或 1,000 筆。自動清除預設關閉，可選 30、90、180 或 365 天。降低上限或縮短期限須確認，移除後無法復原。
- 缺少封面，或播放頁有集數資訊但紀錄缺少集號時，會用影片 ID 查詢 Netflix 官方作品頁，不帶登入 Cookie 或來源網址。比對單集 ID 後補上季數、集號與劇照。找不到單集時可能只顯示整部作品的封面，圖片缺失或過期時顯示播放圖示。
- 辨認出前情提要時會等正片標題出現再記錄。進度代表播放器位置占總片長的比例，快轉也會改變數值。播放中約每 30 秒更新，暫停、結束或離開時也會嘗試儲存。關閉分頁過快可能來不及寫入。
- 依照 [Netflix 官方說明](https://help.netflix.com/zh-tw/node/101917) 下載 CSV。使用 UTF-8、逗號分隔、含片名和日期欄位的檔案，大小上限 5 MiB。支援 Title、Date 和常見中文欄名。日期可使用年／月／日，年份在最後時請先指定月日或日月順序。
- 選擇 CSV 後核對預覽中的日期範例、略過及移除數量，再確認匯入。若想保留超過 100 筆，請先提高上限。相同片名和日期的項目去重，有影片 ID 時也會檢查 ID。缺少 ID 時，按搜尋連結會在新分頁開啟 Netflix 搜尋。CSV 在本機處理，不會上傳。

## 資料與隱私

**共用同一個 Chrome 設定檔的人都可以看到這份清單。** 切換 Netflix 帳號或 Profile 後仍然共用。進入播放頁並取得影片 ID 和標題即會記錄，無法據此判斷是否真的播放或看完。安裝前的歷史可手動匯入。

- `storage` 用於本機紀錄、收藏、設定與最近選取的 ID。擴充功能沒有同步伺服器。顯示封面時會向 Netflix 圖片網域請求圖片。點選沒有 ID 的項目時會將片名交給 Netflix 搜尋。
- `alarms` 讓 Chrome 每小時檢查過期紀錄。啟動瀏覽器或開啟清單時也會檢查。
- `https://www.netflix.com/*` 用於讀取播放頁的影片標題和網址、辨認和重用分頁。網站改版或標題在約 15 秒內未出現時，可能無法記錄。
- 自 1.0.1 起，會在下一次成功儲存觀看紀錄時簡化有效舊網址並移除舊圖示。保留標題、ID、時間與相對順序，重看的影片依原規則更新。無法驗證的紀錄不顯示，仍受清單容量上限限制。

## 開發

WSL Ubuntu 的開發目錄為 `~/projects/hypertec/NetflixHistory`。從 Windows 檔案總管開啟 `\\wsl.localhost\Ubuntu\home\ryan\projects\hypertec\NetflixHistory`。舊版商店宣傳圖與截圖放在 [store/](store/)，不納入擴充功能套件。

參閱 [產品範圍](PRODUCT.md)、[操作與測試](AGENTS.md) 和 [決策紀錄](docs/ADR/README.md)。

## 實機驗證

重新載入擴充功能後重新開啟 Netflix 播放頁。測試會影響 Netflix 觀看紀錄。

1. 播放電影並暫停，核對封面與進度，確認沒有季集標示。
2. 播放多季影集，在播放器按「下一集」，確認兩筆紀錄的集名、劇照及進度分開保存。
3. 開啟另一季相同集號的影片，略過前情提要後暫停。比對季別、集號及集名，並以正片播放位置除以正片長度核對百分比。

## Contributing | 貢獻

Contributions are welcome through pull requests. 歡迎透過 Pull Request 貢獻。

## License | 授權

MIT License
