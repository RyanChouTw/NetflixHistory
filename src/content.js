class NetflixTracker {
    constructor() {
        this.observer = null;
        this.checkInfoInterval = null;
        this.currentUrl = location.href;
        this.isActive = true;
        this.lastRecordedVideoId = null;
    }

    async init() {
        try {
            await this.checkExtensionStatus();
            this.setupObserver();
            this.checkInitialPage();
        } catch (error) {
            console.error(chrome.i18n.getMessage('initializationFailed'), error);
            this.cleanup();
        }
    }

    async checkExtensionStatus() {
        try {
            await chrome.runtime.sendMessage({ type: 'PING' });
            return true;
        } catch (error) {
            this.isActive = false;
            throw new Error(chrome.i18n.getMessage('extensionInactive'));
        }
    }

    async getVideoInfo() {
        if (!this.isActive) return null;

        try {
            console.log('開始抓取影片資訊，當前URL:', location.href);
            
            // 取得標題 - 嘗試多種選擇器
            const titleSelectors = [
                '[data-uia="video-title"]',
                '.video-title h4',
                '.video-title',
                'h1[data-uia="title-field"]',
                '.previewModal--player .video-title',
                '.episode-title',
                '.fallback-text'
            ];
            
            let titleElement = null;
            let title = null;
            
            for (const selector of titleSelectors) {
                titleElement = document.querySelector(selector);
                if (titleElement) {
                    title = titleElement.textContent?.trim();
                    if (title) {
                        console.log(`找到標題 (${selector}):`, title);
                        break;
                    }
                }
            }
            
            if (!title) {
                console.log('警告：嘗試了所有選擇器都未找到標題');
            }

            // 取得影片ID和URL
            const url = location.href;
            let videoId = null;

            // 首先嘗試從 URL 參數中提取真實的影片 ID
            const urlParams = new URLSearchParams(url.split('?')[1] || '');
            const tctxParam = urlParams.get('tctx');
            console.log('tctx參數:', tctxParam);
            
            if (tctxParam) {
                // 從 tctx 參數中提取 Video:ID
                const videoMatch = tctxParam.match(/Video(?:%3A|:)(\d+)/);
                console.log('Video匹配結果:', videoMatch);
                if (videoMatch && videoMatch[1]) {
                    videoId = videoMatch[1];
                    console.log('從 tctx 參數中找到影片 ID:', videoId);
                }
            }

            // 如果從參數中找不到，則使用 URL 路徑中的 ID
            if (!videoId && url.includes('/watch/')) {
                videoId = url.split('/watch/')[1].split('?')[0];
                console.log('從 URL 路徑中找到影片 ID:', videoId);
            }

            // 使用通用的播放圖示
            const thumbnail = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI0OCIgaGVpZ2h0PSI0OCIgdmlld0JveD0iMCAwIDI0IDI0IiBmaWxsPSJub25lIiBzdHJva2U9IiNlNTA5MTQiIHN0cm9rZS13aWR0aD0iMiIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIj48Y2lyY2xlIGN4PSIxMiIgY3k9IjEyIiByPSIxMCI+PC9jaXJjbGU+PHBvbHlnb24gcG9pbnRzPSIxMCA4IDE2IDEyIDEwIDE2IDEwIDgiPjwvcG9seWdvbj48L3N2Zz4=';

            console.log('Video info found:', { title, videoId, thumbnail });
            
            // 檢查是否成功取得必要資訊
            if (!title) {
                console.log('警告：未找到影片標題');
            }
            if (!videoId) {
                console.log('警告：未找到影片ID');
            }
            
            return { title, videoId, thumbnail, url };
        } catch (error) {
            console.error(chrome.i18n.getMessage('getVideoInfoFailed'), error);
            return null;
        }
    }

    async saveVideoInfo(videoInfo) {
        if (!this.isActive || !videoInfo) return;

        try {
            await chrome.runtime.sendMessage({
                type: 'SAVE_NETFLIX_HISTORY',
                data: {
                    id: videoInfo.videoId,
                    title: videoInfo.title,
                    thumbnail: videoInfo.thumbnail,
                    url: videoInfo.url,
                    timestamp: Date.now()
                }
            });
            console.log(chrome.i18n.getMessage('videoInfoSaved'));
        } catch (error) {
            console.error(chrome.i18n.getMessage('saveVideoInfoFailed'), error);
            this.isActive = false;
            this.cleanup();
        }
    }

    captureNetflixInfo() {
        if (!this.isActive) return;
        
        // 如果已經在運行，就不要重複啟動
        if (this.checkInfoInterval) {
            console.log('Already capturing info, skipping...');
            return;
        }

        console.log(chrome.i18n.getMessage('startCapturingNetflixInfo'));
        let attempts = 0;
        const maxAttempts = 15; // 增加嘗試次數

        this.checkInfoInterval = setInterval(async () => {
            if (!this.isActive || attempts >= maxAttempts) {
                clearInterval(this.checkInfoInterval);
                this.checkInfoInterval = null;
                return;
            }

            try {
                const videoInfo = await this.getVideoInfo();
                console.log('Found info:', videoInfo); // 除錯用

                if (videoInfo?.title && videoInfo?.videoId) {
                    await this.saveVideoInfo(videoInfo);
                    // 成功取得標題和影片ID後立即停止
                    clearInterval(this.checkInfoInterval);
                    this.checkInfoInterval = null;
                }
            } catch (error) {
                console.error(chrome.i18n.getMessage('captureInfoError'), error);
                clearInterval(this.checkInfoInterval);
                this.checkInfoInterval = null;
            }

            attempts++;
        }, 1000);

        // 延長總等待時間到 15 秒
        setTimeout(() => {
            if (this.checkInfoInterval) {
                clearInterval(this.checkInfoInterval);
                this.checkInfoInterval = null;
            }
        }, 15000);
    }

    setupObserver() {
        if (!this.isActive) return;

        this.observer = new MutationObserver(() => {
            if (!this.isActive) {
                this.cleanup();
                return;
            }

            if (this.currentUrl !== location.href) {
                this.currentUrl = location.href;
                if (this.currentUrl.includes('netflix.com/watch/')) {
                    console.log(chrome.i18n.getMessage('urlChangedToWatchPage'));
                    this.captureNetflixInfo();
                }
            }

            // 檢測播放按鈕點擊後的播放狀態變化
            // 只在觀看頁面(/watch/)才檢測影片播放
            if (location.href.includes('netflix.com/watch/')) {
                const videoElement = document.querySelector('video');
                if (videoElement && !videoElement.paused) {
                    // 如果發現正在播放影片，且之前沒有記錄這個影片，就記錄它
                    const currentVideoId = this.currentUrl.includes('/watch/') ? 
                        this.currentUrl.split('/watch/')[1].split('?')[0] : null;
                    
                    if (currentVideoId && (!this.lastRecordedVideoId || this.lastRecordedVideoId !== currentVideoId)) {
                        console.log(chrome.i18n.getMessage('newVideoPlayDetected'));
                        this.lastRecordedVideoId = currentVideoId;
                        this.captureNetflixInfo();
                    }
                }
            }
        });

        this.observer.observe(document.body, { 
            subtree: true, 
            childList: true,
            attributes: true,
            attributeFilter: ['src', 'class']
        });

        // 增加對播放事件的直接監聽
        document.addEventListener('play', (event) => {
            if (event.target.tagName === 'VIDEO' && location.href.includes('netflix.com/watch/')) {
                console.log(chrome.i18n.getMessage('videoPlayEventDetected'));
                setTimeout(() => this.captureNetflixInfo(), 1000);
            }
        }, true);
    }

    checkInitialPage() {
        if (location.href.includes('netflix.com/watch/')) {
            console.log(chrome.i18n.getMessage('initialPageIsWatchPage'));
            this.captureNetflixInfo();
        }
    }

    cleanup() {
        try {
            console.log(chrome.i18n.getMessage('cleanupResources'));
        } catch (error) {
            console.log('Cleaning up resources...');
        }
        if (this.observer) {
            this.observer.disconnect();
            this.observer = null;
        }
        if (this.checkInfoInterval) {
            clearInterval(this.checkInfoInterval);
            this.checkInfoInterval = null;
        }
        this.isActive = false;
    }
}

// 初始化追蹤器
const tracker = new NetflixTracker();
tracker.init().catch(console.error);

// 處理擴充功能被停用的情況
window.addEventListener('beforeunload', () => {
    tracker.cleanup();
});

// 處理頁面隱藏時的清理
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
        tracker.cleanup();
    }
});