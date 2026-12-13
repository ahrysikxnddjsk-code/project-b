/**
 * firebaseBackend.js — W14 正式後端整合模組（Firebase Auth + Cloud Firestore + Firebase AI Logic）
 * 設計規範：
 * - 完全實作與 W13 mockDataService.js / mockAiService.js 相同的非同步 Promise 介面契約。
 * - 若 firebaseConfig.js 尚未填入真實設定，自動回傳未啟用狀態並維持 W13 模擬服務運作。
 */
const FIREBASE_SDK_VER = "13.4.0";

function isFirebaseConfigured(cfg) {
  return !!(
    cfg &&
    cfg.apiKey &&
    cfg.projectId &&
    !String(cfg.apiKey).startsWith("PASTE_") &&
    !String(cfg.projectId).startsWith("PASTE_")
  );
}

const AVATAR_PALETTE = [
  "#0d9488", "#2563eb", "#7c3aed", "#db2777", "#ea580c",
  "#059669", "#0284c7", "#4f46e5", "#d97706", "#0891b2"
];

function pickColor(seed) {
  const n = typeof seed === "number" ? seed : String(seed || "").length;
  return AVATAR_PALETTE[Math.abs(n) % AVATAR_PALETTE.length];
}

function genId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function genInviteCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

async function initFirebaseBackend() {
  const cfg = window.SPLITTRIP_FIREBASE_CONFIG;
  if (!isFirebaseConfigured(cfg)) {
    window.SplitTrip = window.SplitTrip || {};
    window.SplitTrip.BackendMode = "demo";
    return false;
  }

  try {
    const [appMod, authMod, fsMod, aiMod] = await Promise.all([
      import(`https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VER}/firebase-app.js`),
      import(`https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VER}/firebase-auth.js`),
      import(`https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VER}/firebase-firestore.js`),
      import(`https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VER}/firebase-ai.js`)
    ]);

    const app = appMod.initializeApp(cfg);
    const auth = authMod.getAuth(app);
    const googleProvider = new authMod.GoogleAuthProvider();
    const db = fsMod.getFirestore(app);

    // 初始化 Firebase AI Logic (Gemini Developer API)
    let geminiModel = null;
    try {
      const ai = aiMod.getAI(app, { backend: new aiMod.GoogleAIBackend() });
      geminiModel = aiMod.getGenerativeModel(ai, {
        model: window.SPLITTRIP_GEMINI_MODEL || "gemini-2.5-flash"
      });
    } catch (aiErr) {
      console.warn("Firebase AI Logic 初始化失敗，將自動降級為本地解析：", aiErr);
    }

    const {
      collection, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc,
      query, where, serverTimestamp
    } = fsMod;

    async function ensureUserDoc(fbUser) {
      const ref = doc(db, "users", fbUser.uid);
      const snap = await getDoc(ref);
      const profile = {
        uid: fbUser.uid,
        displayName: fbUser.displayName || (fbUser.email ? fbUser.email.split("@")[0] : "旅伴"),
        email: fbUser.email || "",
        avatarUrl: fbUser.photoURL || "",
        avatarColor: pickColor(fbUser.uid)
      };
      if (!snap.exists()) {
        await setDoc(ref, { ...profile, joinedTripIds: [], createdAt: serverTimestamp() });
      } else {
        const existing = snap.data();
        profile.avatarColor = existing.avatarColor || profile.avatarColor;
        await updateDoc(ref, {
          displayName: profile.displayName,
          email: profile.email,
          avatarUrl: profile.avatarUrl,
          updatedAt: serverTimestamp()
        });
      }
      return profile;
    }

    async function hydrateTrip(tripSnap) {
      if (!tripSnap.exists()) return null;
      const base = tripSnap.data();
      const tripId = tripSnap.id;

      const [expSnap, settleSnap] = await Promise.all([
        getDocs(collection(db, "trips", tripId, "expenses")),
        getDocs(collection(db, "trips", tripId, "settlements"))
      ]);

      const expenses = expSnap.docs
        .map((d) => ({ expenseId: d.id, ...d.data() }))
        .sort((a, b) => String(b.createdAtIso || b.date || "").localeCompare(String(a.createdAtIso || a.date || "")));

      const settlementsPaid = {};
      settleSnap.docs.forEach((d) => {
        const data = d.data();
        settlementsPaid[d.id] = !!data.isPaid;
      });

      return {
        tripId,
        tripName: base.tripName,
        dateRange: base.dateRange || "未設定日期",
        inviteCode: base.inviteCode,
        createdBy: base.createdBy,
        createdAt: base.createdAtIso || "",
        members: base.members || [],
        memberUids: base.memberUids || [],
        expenses,
        settlementsPaid
      };
    }

    const FirebaseDataService = {
      isCloud: true,
      getDemoAccounts() {
        return [];
      },

      onAuthChange(cb) {
        return authMod.onAuthStateChanged(auth, async (fbUser) => {
          if (!fbUser) {
            cb(null);
            return;
          }
          try {
            const profile = await ensureUserDoc(fbUser);
            cb(profile);
          } catch (err) {
            console.error("讀取使用者資料失敗：", err);
            cb({
              uid: fbUser.uid,
              displayName: fbUser.displayName || "旅伴",
              email: fbUser.email || "",
              avatarColor: pickColor(fbUser.uid)
            });
          }
        });
      },

      async getCurrentUser() {
        return new Promise((resolve) => {
          const unsub = authMod.onAuthStateChanged(auth, async (fbUser) => {
            unsub();
            if (!fbUser) return resolve(null);
            try {
              resolve(await ensureUserDoc(fbUser));
            } catch (_) {
              resolve({
                uid: fbUser.uid,
                displayName: fbUser.displayName || "旅伴",
                email: fbUser.email || "",
                avatarColor: pickColor(fbUser.uid)
              });
            }
          });
        });
      },

      async signInWithGoogle() {
        const cred = await authMod.signInWithPopup(auth, googleProvider);
        return await ensureUserDoc(cred.user);
      },

      async signOut() {
        await authMod.signOut(auth);
      },

      async listTripsForUser(uid) {
        const q = query(collection(db, "trips"), where("memberUids", "array-contains", uid));
        const snap = await getDocs(q);
        const list = await Promise.all(snap.docs.map((d) => hydrateTrip(d)));
        return list
          .filter(Boolean)
          .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
      },

      async getTrip(tripId) {
        const snap = await getDoc(doc(db, "trips", tripId));
        return await hydrateTrip(snap);
      },

      async createTrip({ tripName, dateRange, memberNames, creator }) {
        const cleanTitle = (tripName || "").trim();
        if (!cleanTitle) throw new Error("請輸入行程名稱");
        const tripId = genId("trip");
        const inviteCode = genInviteCode();

        const names = (memberNames || []).map((n) => n.trim()).filter(Boolean);
        const uniqueNames = [creator.displayName];
        names.forEach((n) => {
          if (!uniqueNames.includes(n)) uniqueNames.push(n);
        });

        const members = uniqueNames.map((name, idx) => ({
          memberId: genId("m"),
          name,
          uid: idx === 0 ? creator.uid : null,
          managedBy: creator.uid,
          avatarColor: idx === 0 ? creator.avatarColor : pickColor(idx)
        }));

        const payload = {
          tripName: cleanTitle,
          dateRange: (dateRange || "").trim() || "未設定日期",
          inviteCode,
          createdBy: creator.uid,
          memberUids: [creator.uid],
          members,
          createdAt: serverTimestamp(),
          createdAtIso: new Date().toISOString()
        };

        await setDoc(doc(db, "trips", tripId), payload);
        return await this.getTrip(tripId);
      },

      async createSampleTripForUser(creator) {
        const members10 = [
          { memberId: "m1", name: creator.displayName || "小明", uid: creator.uid, avatarColor: creator.avatarColor || AVATAR_PALETTE[0] },
          { memberId: "m2", name: "小華", uid: null, avatarColor: AVATAR_PALETTE[1] },
          { memberId: "m3", name: "阿傑", uid: null, avatarColor: AVATAR_PALETTE[2] },
          { memberId: "m4", name: "美玲", uid: null, avatarColor: AVATAR_PALETTE[3] },
          { memberId: "m5", name: "大衛", uid: null, avatarColor: AVATAR_PALETTE[4] },
          { memberId: "m6", name: "婷婷", uid: null, avatarColor: AVATAR_PALETTE[5] },
          { memberId: "m7", name: "佳佳", uid: null, avatarColor: AVATAR_PALETTE[6] },
          { memberId: "m8", name: "阿豪", uid: null, avatarColor: AVATAR_PALETTE[7] },
          { memberId: "m9", name: "小雅", uid: null, avatarColor: AVATAR_PALETTE[8] },
          { memberId: "m10", name: "凱文", uid: null, avatarColor: AVATAR_PALETTE[9] }
        ];
        const all10 = members10.map((m) => m.memberId);
        const drinkers6 = ["m1", "m2", "m3", "m5", "m8", "m10"];
        const seafood8 = ["m1", "m2", "m3", "m4", "m5", "m6", "m7", "m8"];
        const tripId = genId("trip");

        await setDoc(doc(db, "trips", tripId), {
          tripName: "墾丁 10 人夏日出遊（雲端示範）",
          dateRange: "2026/08/14 - 08/16",
          inviteCode: genInviteCode(),
          createdBy: creator.uid,
          memberUids: [creator.uid],
          members: members10,
          createdAt: serverTimestamp(),
          createdAtIso: new Date().toISOString()
        });

        const sampleExpenses = [
          {
            id: "exp_carrefour",
            title: "家樂福採買",
            category: "採買",
            date: "2026-08-14",
            payerId: "m1",
            totalAmount: 4800,
            isSubItemSplit: true,
            subItems: [
              { itemName: "食物零食", amount: 3000, participantIds: all10 },
              { itemName: "酒類飲品", amount: 1800, participantIds: drinkers6 }
            ],
            createdAtIso: "2026-08-14T14:20:00Z"
          },
          {
            id: "exp_villa",
            title: "包棟民宿",
            category: "住宿",
            date: "2026-08-14",
            payerId: "m5",
            totalAmount: 15000,
            isSubItemSplit: false,
            subItems: [{ itemName: "包棟民宿", amount: 15000, participantIds: all10 }],
            createdAtIso: "2026-08-14T15:30:00Z"
          },
          {
            id: "exp_seafood",
            title: "恆春海鮮餐廳",
            category: "餐飲",
            date: "2026-08-15",
            payerId: "m4",
            totalAmount: 3600,
            isSubItemSplit: false,
            subItems: [{ itemName: "恆春海鮮餐廳", amount: 3600, participantIds: seafood8 }],
            createdAtIso: "2026-08-15T18:45:00Z"
          },
          {
            id: "exp_car",
            title: "租車費用",
            category: "交通",
            date: "2026-08-15",
            payerId: "m2",
            totalAmount: 1200,
            isSubItemSplit: false,
            subItems: [{ itemName: "租車費用", amount: 1200, participantIds: all10 }],
            createdAtIso: "2026-08-15T09:10:00Z"
          }
        ];

        await Promise.all(
          sampleExpenses.map(({ id, ...data }) =>
            setDoc(doc(db, "trips", tripId, "expenses", id), {
              ...data,
              createdAt: serverTimestamp()
            })
          )
        );
        return await this.getTrip(tripId);
      },

      async joinTripByCode(inviteCode, user) {
        const code = (inviteCode || "").trim().toUpperCase();
        if (!code) throw new Error("請輸入 6 碼邀請碼");
        const q = query(collection(db, "trips"), where("inviteCode", "==", code));
        const snap = await getDocs(q);
        if (snap.empty) throw new Error(`找不到邀請碼「${code}」對應的雲端行程`);

        const tripDoc = snap.docs[0];
        const data = tripDoc.data();
        const members = [...(data.members || [])];
        const memberUids = Array.from(new Set([...(data.memberUids || []), user.uid]));

        const already = members.find((m) => m.uid === user.uid);
        if (!already) {
          const guest = members.find((m) => !m.uid && m.name === user.displayName);
          if (guest) {
            guest.uid = user.uid;
          } else {
            members.push({
              memberId: genId("m"),
              name: user.displayName,
              uid: user.uid,
              avatarColor: user.avatarColor || pickColor(members.length)
            });
          }
        }

        await updateDoc(doc(db, "trips", tripDoc.id), { members, memberUids, updatedAt: serverTimestamp() });
        return await this.getTrip(tripDoc.id);
      },

      async addMembersBatch(tripId, memberNames) {
        const cleaned = (memberNames || [])
          .map((n) => String(n || "").trim())
          .filter(Boolean);
        if (cleaned.length === 0) throw new Error("請輸入至少一個角色名稱");

        const ref = doc(db, "trips", tripId);
        const snap = await getDoc(ref);
        if (!snap.exists()) throw new Error("找不到行程");

        const members = [...(snap.data().members || [])];
        const existingNames = new Set(members.map((m) => m.name));
        const added = [];

        cleaned.forEach((name) => {
          if (!existingNames.has(name)) {
            existingNames.add(name);
            const item = {
              memberId: genId("m"),
              name,
              uid: null,
              managedBy: auth.currentUser ? auth.currentUser.uid : null,
              avatarColor: pickColor(members.length)
            };
            members.push(item);
            added.push(item);
          }
        });

        if (added.length === 0) {
          throw new Error("輸入的角色名稱皆已存在於此行程中");
        }

        await updateDoc(ref, { members, updatedAt: serverTimestamp() });
        return { trip: await this.getTrip(tripId), added };
      },

      async addGuestMember(tripId, memberName) {
        const res = await this.addMembersBatch(tripId, [memberName]);
        return res.trip;
      },

      async renameMember(tripId, memberId, newName) {
        const clean = String(newName || "").trim();
        if (!clean) throw new Error("請輸入新的角色名稱");
        const ref = doc(db, "trips", tripId);
        const snap = await getDoc(ref);
        if (!snap.exists()) throw new Error("找不到行程");

        const members = [...(snap.data().members || [])];
        const target = members.find((m) => m.memberId === memberId);
        if (!target) throw new Error("找不到指定角色");
        if (members.some((m) => m.memberId !== memberId && m.name === clean)) {
          throw new Error(`角色名稱「${clean}」已重複`);
        }
        target.name = clean;
        await updateDoc(ref, { members, updatedAt: serverTimestamp() });
        return await this.getTrip(tripId);
      },

      async removeMember(tripId, memberId) {
        const trip = await this.getTrip(tripId);
        if (!trip) throw new Error("找不到行程");
        if (trip.members.length <= 1) {
          throw new Error("行程至少需要保留 1 位角色");
        }
        const target = trip.members.find((m) => m.memberId === memberId);
        if (!target) throw new Error("找不到指定角色");

        const usedExpense = (trip.expenses || []).find(
          (e) =>
            e.payerId === memberId ||
            (e.subItems || []).some((s) => (s.participantIds || []).includes(memberId))
        );
        if (usedExpense) {
          throw new Error(`角色「${target.name}」已參與「${usedExpense.title}」花費，請先編輯或刪除相關花費後再移除`);
        }

        const nextMembers = trip.members.filter((m) => m.memberId !== memberId);
        await updateDoc(doc(db, "trips", tripId), {
          members: nextMembers,
          updatedAt: serverTimestamp()
        });
        return await this.getTrip(tripId);
      },

      async deleteTrip(tripId) {
        const ref = doc(db, "trips", tripId);
        const snap = await getDoc(ref);
        if (!snap.exists()) throw new Error("找不到要刪除的行程");
        const data = snap.data();
        if (auth.currentUser && data.createdBy && data.createdBy !== auth.currentUser.uid) {
          throw new Error("只有行程建立者可以刪除此行程");
        }

        const [expSnap, settleSnap] = await Promise.all([
          getDocs(collection(db, "trips", tripId, "expenses")),
          getDocs(collection(db, "trips", tripId, "settlements"))
        ]);

        await Promise.all([
          ...expSnap.docs.map((d) => deleteDoc(d.ref)),
          ...settleSnap.docs.map((d) => deleteDoc(d.ref))
        ]);
        await deleteDoc(ref);
      },

      async saveExpense(tripId, expenseData) {
        const validation = window.SplitTrip.Engine.validateExpense(expenseData);
        if (!validation.valid) throw new Error(validation.errors[0]);

        const expId = expenseData.expenseId || genId("exp");
        const { expenseId: _ignore, ...cleanData } = expenseData;
        await setDoc(doc(db, "trips", tripId, "expenses", expId), {
          ...cleanData,
          updatedAt: serverTimestamp(),
          createdAtIso: cleanData.createdAtIso || new Date().toISOString()
        }, { merge: true });

        return await this.getTrip(tripId);
      },

      async deleteExpense(tripId, expenseId) {
        await deleteDoc(doc(db, "trips", tripId, "expenses", expenseId));
        return await this.getTrip(tripId);
      },

      async toggleSettlementPaid(tripId, transferKey) {
        const ref = doc(db, "trips", tripId, "settlements", transferKey);
        const snap = await getDoc(ref);
        const nextVal = !(snap.exists() && snap.data().isPaid);
        await setDoc(ref, {
          isPaid: nextVal,
          paidAt: nextVal ? serverTimestamp() : null
        }, { merge: true });
        return await this.getTrip(tripId);
      }
    };

    const FallbackAi = window.SplitTrip.AiService;

    const GeminiAiService = {
      isCloudAi: !!geminiModel,
      SAMPLE_RECEIPTS: FallbackAi.SAMPLE_RECEIPTS,

      async parseReceiptText(rawText, members) {
        if (!geminiModel) {
          return await FallbackAi.parseReceiptText(rawText, members);
        }
        const memberListStr = members.map((m) => `${m.memberId}:${m.name}`).join(", ");
        const prompt = `你是「旅帳通 SplitTrip」的專業分帳收據解析助理。
請將以下購物明細文字整理成 JSON，依品項性質合理歸類為子項目（例如「食物零食（全員）」與「酒類飲品（指定分攤）」；若無酒類可歸類為 1 組或多組合理品項）。
成員清單：${memberListStr}

請嚴格只回傳純 JSON（不要加 markdown 標記或任何額外說明），格式如下：
{
  "totalAmount": 總金額數字,
  "subItems": [
    { "itemName": "子項目名稱", "amount": 金額數字, "isAlcohol": false }
  ],
  "summary": "一句繁體中文簡短摘要"
}

購物明細文字：
${rawText}`;

        try {
          const result = await geminiModel.generateContent(prompt);
          const text = result.response.text().trim();
          const cleaned = text.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```$/i, "").trim();
          const parsed = JSON.parse(cleaned);
          if (!parsed || !Array.isArray(parsed.subItems) || parsed.subItems.length === 0) {
            throw new Error("AI 回傳格式不完整");
          }

          const allIds = members.map((m) => m.memberId);
          const suggestedDrinkerCount = Math.min(allIds.length, Math.max(1, allIds.length >= 6 ? 6 : Math.ceil(allIds.length / 2)));
          const suggestedDrinkers = allIds.slice(0, suggestedDrinkerCount);

          let sum = 0;
          const subItems = parsed.subItems.map((s) => {
            const amt = Math.round(Number(s.amount || 0) * 100) / 100;
            sum = Math.round((sum + amt) * 100) / 100;
            return {
              itemName: String(s.itemName || "消費品項"),
              amount: amt,
              participantIds: s.isAlcohol ? [...suggestedDrinkers] : [...allIds]
            };
          }).filter((s) => s.amount > 0);

          if (subItems.length === 0) throw new Error("無有效金額");

          return {
            totalAmount: sum,
            isSubItemSplit: subItems.length > 1,
            subItems,
            summary: `Gemini AI 解析完成：${parsed.summary || `共拆分為 ${subItems.length} 組子項目（請檢查並調整分攤人員後再儲存）`}`
          };
        } catch (err) {
          console.warn("Gemini 解析失敗，改用本地規則降級解析：", err);
          const fb = await FallbackAi.parseReceiptText(rawText, members);
          fb.summary = `${fb.summary}（Gemini 暫時忙碌，已自動降級本地解析）`;
          return fb;
        }
      },

      async askTripAssistant(question, trip, settlement, currentUser) {
        const cleanQ = (question || "").trim();
        if (!cleanQ) throw new Error("請輸入想詢問的帳務問題");

        // 安全邊界：唯讀助理，拒絕任何修改或刪除資料庫要求
        if (/(刪除|刪掉|清空|修改|竄改|移除|幫我記|直接扣款|轉帳出去)/.test(cleanQ)) {
          return "為了保障團隊帳目安全，「AI 分帳小幫手」僅具備唯讀查詢與分析權限，無法幫您新增、修改或刪除任何花費紀錄。請您手動透過介面按鈕操作確認。";
        }

        if (!geminiModel) {
          return await FallbackAi.askTripAssistant(cleanQ, trip, settlement, currentUser);
        }

        const nameOf = (id) => (trip.members.find((m) => m.memberId === id)?.name || id);
        const contextObj = {
          tripName: trip.tripName,
          currentUserName: currentUser.displayName,
          totalTripAmount: settlement.totalTripAmount,
          membersCount: trip.members.length,
          expenses: trip.expenses.map((e) => ({
            title: e.title,
            category: e.category,
            date: e.date,
            payer: nameOf(e.payerId),
            totalAmount: e.totalAmount,
            subItems: e.subItems.map((s) => ({
              itemName: s.itemName,
              amount: s.amount,
              participants: s.participantIds.map(nameOf)
            }))
          })),
          memberBalances: settlement.memberBalances.map((b) => ({
            name: b.name,
            paid: b.paid,
            owed: b.owed,
            net: b.net
          })),
          optimizedTransfers: settlement.transfers.map((t) => ({
            from: nameOf(t.fromMemberId),
            to: nameOf(t.toMemberId),
            amount: t.amount,
            isPaid: !!(trip.settlementsPaid && trip.settlementsPaid[t.key])
          }))
        };

        const prompt = `你是「旅帳通 SplitTrip」的唯讀 AI 分帳小幫手。
請嚴格根據以下 JSON 行程帳務資料，用親切清楚的繁體中文回答使用者問題。
規則：
1. 只能依據提供資料回答，不可編造不存在的金額或花費。
2. 你是唯讀查詢助理，若使用者要求刪除、修改或新增資料，請明確婉拒並請使用者透過介面手動操作。
3. 回答精簡有條理，金額以 NT$ 標示。

行程帳務資料：
${JSON.stringify(contextObj)}

使用者提問：${cleanQ}`;

        try {
          const res = await geminiModel.generateContent(prompt);
          return res.response.text().trim();
        } catch (err) {
          console.warn("Gemini 對話失敗，改用本地規則回覆：", err);
          return await FallbackAi.askTripAssistant(cleanQ, trip, settlement, currentUser);
        }
      }
    };

    window.SplitTrip = window.SplitTrip || {};
    window.SplitTrip.DataService = FirebaseDataService;
    window.SplitTrip.AiService = GeminiAiService;
    window.SplitTrip.BackendMode = "firebase";
    return true;
  } catch (err) {
    console.warn("Firebase SDK 載入失敗，將以本機示範模式運作：", err);
    window.SplitTrip = window.SplitTrip || {};
    window.SplitTrip.BackendMode = "demo";
    return false;
  }
}

window.SplitTrip = window.SplitTrip || {};
window.SplitTrip.initFirebaseBackend = initFirebaseBackend;
