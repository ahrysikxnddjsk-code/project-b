# 旅帳通 SplitTrip — 團體出遊智慧分帳與最佳化結算系統（W13 前端開發版）

專為多人團體出遊打造的響應式網頁應用（RWD Web App），支援「單筆消費子項目彈性拆帳（例：家樂福採買食物 10 人平分 ＋ 酒類 6 人分攤）」與「最少轉帳次數智慧結算演算法」。

## 專案目錄與分層架構

```text
├── index.html                      # 單頁式入口檔（位於根目錄，供 GitHub Pages 直接發布）
├── css/
│   └── style.css                   # FinTech 風格與響應式設計（支援 375px 手機至 1280px+ 桌機）
└── js/
    ├── logic/
    │   └── splitEngine.js          # 純邏輯層：子項目分攤計算、防呆檢核、貪婪最小化轉帳演算法
    ├── services/
    │   ├── mockDataService.js      # 資料存取層（W13 使用 localStorage 模擬，全 async 介面供 W14 替換 Firebase）
    │   └── mockAiService.js        # AI 服務層（W13 模擬收據品項分類，W14 替換 Cloud Functions + AI API）
    ├── ui/
    │   └── renderers.js            # 介面渲染層：大廳、總覽、彈性拆帳表單、結算、成員管理
    └── app.js                      # 控制層：狀態管理與事件委派
```

## 快速部署至 GitHub Pages（取得 W13 作業網址）

1. 在 GitHub 建立一個新的 **Public Repository**（例如命名為 `splittrip`）。
2. 將本專案解壓縮後的全部檔案（確保 `index.html`、`css/`、`js/` 直接位於專案最上層）上傳或推送到 `main` 分支。
3. 進入 Repository 的 **Settings → Pages**。
4. 在 **Build and deployment → Source** 選擇 **Deploy from a branch**，Branch 選擇 **`main`**、資料夾選擇 **`/ (root)`**，點選 **Save**。
5. 等待約 1～2 分鐘，頁面頂端會顯示公開網址：`https://<你的GitHub帳號>.github.io/splittrip/`，用手機與無痕視窗確認開啟正常即可繳交至 W13 作業表單。

## 功能驗證清單（對應最終系統規格書）

- **F1 模擬帳號登入**：支援快速切換 4 組預建角色（小明／小華／大衛／美玲）或自訂名稱登入。
- **F2 行程群組管理**：內建「墾丁 10 人夏日出遊（邀請碼 `KT2026`）」示範行程，支援建立新行程、輸入邀請碼加入、新增暫代成員。
- **F3 單筆消費子項目彈性拆帳**：支援家樂福 $4,800（食物 $3,000 / 10人 ＋ 酒類 $1,800 / 6人）複合拆帳與即時防呆檢核。
- **F4 智慧結算與轉帳優化**：自動配對最多 N-1 筆轉帳、支援標記已還款、一鍵複製 LINE 通知與匯出 CSV 報表。
- **F5 AI 收據明細解析（模擬）**：貼上購物明細文字即可自動分類食物與酒水並帶入拆帳表單。
