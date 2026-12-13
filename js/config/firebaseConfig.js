/**
 * firebaseConfig.js — Firebase 專案設定檔（W14 雲端與 Gemini AI 整合）
 * 使用方式：
 * 1. 前往 Firebase Console -> 專案設定 -> 您的應用程式（網頁）複製 firebaseConfig。
 * 2. 將下方 apiKey / authDomain / projectId 等欄位替換為您的 Firebase 專案值。
 * 3. 若尚未填入（仍為佔位文字），系統會自動以本機示範模式運作，不會白屏報錯。
 * 資安提醒：此處僅放 Firebase Web App 公開識別設定，嚴禁貼入私有後端金鑰或個人密碼。
 */
window.SPLITTRIP_FIREBASE_CONFIG = {
  apiKey: "AIzaSyCsU9kwbw_vgc7rI3TPTjwEeR17HRHpwvs",
  authDomain: "project-b-55a2a.firebaseapp.com",
  projectId: "project-b-55a2a",
  storageBucket: "project-b-55a2a.firebasestorage.app",
  messagingSenderId: "1029851234892",
  appId: "1:1029851234892:web:932a72b280abadf7f56ae9"
};

// Firebase AI Logic 使用的 Gemini 模型名稱（透過 Firebase AI Logic 免暴露 Gemini API Key）
window.SPLITTRIP_GEMINI_MODEL = "gemini-2.5-flash";
