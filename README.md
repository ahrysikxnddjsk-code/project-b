# 旅帳通 SplitTrip — 團體出遊智慧分帳與最佳化結算系統（W14 雲端與 Gemini AI 整合版）

本專案為 Project B 完整版本，整合課程必備四項技術：**GitHub Pages**、**Firebase Authentication（Google 登入）**、**Cloud Firestore（雲端資料庫與安全規則）** 與 **Firebase AI Logic（內建 Gemini AI）**。

## 專案目錄結構

```text
├── index.html                       # 根目錄入口（GitHub Pages 發布點）
├── firestore.rules                  # Cloud Firestore 安全規則（直接複製貼至 Firebase Console）
├── css/
│   └── style.css                    # FinTech 風格與 375px~1280px+ RWD 樣式（含 AI 小幫手抽屜）
└── js/
    ├── config/
    │   └── firebaseConfig.js        # Firebase Web App 公開設定檔（填入設定即自動切換雲端模式）
    ├── logic/
    │   └── splitEngine.js           # 純商業邏輯層（零修改沿用 W13 拆帳與最小轉帳演算法）
    ├── services/
    │   ├── firebaseBackend.js       # W14 正式雲端服務（Google Auth + Firestore + Firebase AI Logic）
    │   ├── mockDataService.js       # 本機降級資料服務（未設定 Firebase 時自動啟用）
    │   └── mockAiService.js         # 本機降級 AI 解析與問答服務
    ├── ui/
    │   └── renderers.js             # 畫面渲染層
    └── app.js                       # 應用控制層
```

## 快速啟用 Firebase 雲端與 Gemini AI（約 5 分鐘）

1. 前往 [Firebase Console](https://console.firebase.google.com/) 建立專案（或沿用現有專案），點選「新增應用程式 → 網頁（</>）」取得 `firebaseConfig`。
2. 打開本專案 `js/config/firebaseConfig.js`，將您專案的 `apiKey`、`authDomain`、`projectId` 等欄位貼上覆蓋。
3. **啟用 Google 登入**：Firebase Console → **Authentication → 登入方式** 啟用 **Google**；接著到 **Authentication → Settings → 已授權的網域**，新增 `ahrysikxnddjsk-code.github.io`。
4. **啟用 Cloud Firestore 與安全規則**：Firebase Console → **Cloud Firestore → 建立資料庫**（標準版 / `asia-east1`）；完成後切至 **規則（Rules）**，將本專案的 `firestore.rules` 完整貼上並按下 **發布**。
5. **啟用內建 Gemini AI**：Firebase Console → **AI Logic → 開始使用**，選擇 **Gemini Developer API** 完成啟用（透過 Firebase AI Logic 呼叫，無須於前端暴露 Gemini API Key）。
6. 將所有檔案上傳至 GitHub `project-b` 儲存庫的 `main` 分支最上層，等待 GitHub Pages 自動重新建置即可於公開網址驗收。
