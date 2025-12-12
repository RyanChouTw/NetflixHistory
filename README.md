# Netflix History Tracker | Netflix 觀看紀錄追蹤器

[English](#english) | [繁體中文](#繁體中文)

---

## English

This Chrome extension allows users to easily track and access their Netflix viewing history.

### Features

- Automatically track Netflix viewing history
- Save viewing history to local storage
- Display viewing history in an organized popup interface
- Quickly resume watching by clicking the play button
- Multi-language support (English/Traditional Chinese)

### Installation

1. Clone this repository or download the ZIP file and extract it.
2. Open Google Chrome and navigate to `chrome://extensions/`.
3. Enable "Developer mode" in the top right corner.
4. Click "Load unpacked" and select the directory containing the extension files.

### Usage

1. Navigate to Netflix and start watching content
2. The extension will automatically track your viewing activity
3. Click the extension icon in the Chrome toolbar to view your history
4. Click the play button next to any item to resume watching

### Project Structure

- `manifest.json`: Extension configuration file
- `src/background.js`: Background service worker for handling extension events
- `src/content.js`: Content script for tracking Netflix viewing activity
- `src/popup.html`: Extension popup interface
- `src/popup.js`: Popup functionality and event handlers
- `_locales/`: Internationalization message files

### Permissions

This extension requires the following permissions:

- `storage`: To save viewing history locally
- `tabs`: To interact with Netflix tabs
- `activeTab`: To access current tab information
- `host_permissions`: To access Netflix domains

---

## 繁體中文

這個 Chrome 擴充功能讓使用者能夠輕鬆追蹤和存取 Netflix 觀看紀錄。

### 功能特色

- 自動追蹤 Netflix 觀看紀錄
- 將觀看紀錄儲存到本地儲存空間
- 在有組織的彈出視窗介面中顯示觀看紀錄
- 點擊播放按鈕快速繼續觀看
- 多語言支援（英文/繁體中文）

### 安裝說明

1. 複製這個儲存庫或下載 ZIP 檔案並解壓縮
2. 開啟 Google Chrome 並前往 `chrome://extensions/`
3. 在右上角啟用「開發人員模式」
4. 點擊「載入未封裝項目」並選擇包含擴充功能檔案的目錄

### 使用方式

1. 前往 Netflix 並開始觀看內容
2. 擴充功能將自動追蹤您的觀看活動
3. 點擊 Chrome 工具列中的擴充功能圖示以查看您的紀錄
4. 點擊任何項目旁的播放按鈕以繼續觀看

### 專案結構

- `manifest.json`: 擴充功能配置檔案
- `src/background.js`: 處理擴充功能事件的背景服務工作者
- `src/content.js`: 追蹤 Netflix 觀看活動的內容腳本
- `src/popup.html`: 擴充功能彈出視窗介面
- `src/popup.js`: 彈出視窗功能和事件處理程序
- `_locales/`: 國際化訊息檔案

### 權限需求

此擴充功能需要以下權限：

- `storage`: 在本地儲存觀看紀錄
- `tabs`: 與 Netflix 分頁互動
- `activeTab`: 存取目前分頁資訊
- `host_permissions`: 存取 Netflix 網域

---

## Contributing | 貢獻

Contributions are welcome! Please feel free to submit a Pull Request.

歡迎貢獻！請隨時提交拉取請求。

## License | 授權

This project is open source and available under the [MIT License](LICENSE).

此專案為開源專案，採用 [MIT 授權](LICENSE)。