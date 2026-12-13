/**
 * mockDataService.js — W13 模擬資料與身分認證服務（使用 localStorage 持久化）
 * 設計原則：
 * - 所有公開方法皆回傳 Promise（async），資料結構完全對應 Cloud Firestore Schema：
 *   users/{uid}, trips/{tripId}, trips/{tripId}/expenses/{expenseId}, trips/{tripId}/settlements/{id}
 * - W14 串接 Firebase 時，僅需建立 firebaseService.js 實作相同方法介面並替換掛載即可，無須修改 UI 與邏輯層。
 */
(function (global) {
  const STORAGE_KEY = "splittrip_w13_db_v1";

  const AVATAR_PALETTE = [
    "#0d9488", "#2563eb", "#7c3aed", "#db2777", "#ea580c",
    "#059669", "#0284c7", "#4f46e5", "#d97706", "#0891b2"
  ];

  const DEMO_ACCOUNTS = [
    { uid: "u_ming", memberId: "m1", displayName: "小明", email: "ming@demo.splittrip", roleHint: "墊付家樂福 · 應收", avatarColor: "#0d9488" },
    { uid: "u_hua", memberId: "m2", displayName: "小華", email: "hua@demo.splittrip", roleHint: "墊付租車 · 應付", avatarColor: "#2563eb" },
    { uid: "u_david", memberId: "m5", displayName: "大衛", email: "david@demo.splittrip", roleHint: "墊付民宿 · 最大應收", avatarColor: "#ea580c" },
    { uid: "u_meiling", memberId: "m4", displayName: "美玲", email: "meiling@demo.splittrip", roleHint: "未喝酒 · 墊付海鮮", avatarColor: "#db2777" }
  ];

  function createSeedDatabase() {
    const members10 = [
      { memberId: "m1", name: "小明", uid: "u_ming", avatarColor: AVATAR_PALETTE[0] },
      { memberId: "m2", name: "小華", uid: "u_hua", avatarColor: AVATAR_PALETTE[1] },
      { memberId: "m3", name: "阿傑", uid: null, avatarColor: AVATAR_PALETTE[2] },
      { memberId: "m4", name: "美玲", uid: "u_meiling", avatarColor: AVATAR_PALETTE[3] },
      { memberId: "m5", name: "大衛", uid: "u_david", avatarColor: AVATAR_PALETTE[4] },
      { memberId: "m6", name: "婷婷", uid: null, avatarColor: AVATAR_PALETTE[5] },
      { memberId: "m7", name: "佳佳", uid: null, avatarColor: AVATAR_PALETTE[6] },
      { memberId: "m8", name: "阿豪", uid: null, avatarColor: AVATAR_PALETTE[7] },
      { memberId: "m9", name: "小雅", uid: null, avatarColor: AVATAR_PALETTE[8] },
      { memberId: "m10", name: "凱文", uid: null, avatarColor: AVATAR_PALETTE[9] }
    ];

    const all10 = members10.map((m) => m.memberId);
    const drinkers6 = ["m1", "m2", "m3", "m5", "m8", "m10"];
    const seafood8 = ["m1", "m2", "m3", "m4", "m5", "m6", "m7", "m8"];

    return {
      currentUser: null,
      users: DEMO_ACCOUNTS.reduce((acc, a) => {
        acc[a.uid] = {
          uid: a.uid,
          displayName: a.displayName,
          email: a.email,
          avatarColor: a.avatarColor,
          joinedTripIds: ["trip_kenting_10"]
        };
        return acc;
      }, {}),
      trips: {
        trip_kenting_10: {
          tripId: "trip_kenting_10",
          tripName: "墾丁 10 人夏日出遊",
          dateRange: "2026/08/14 - 08/16",
          inviteCode: "KT2026",
          createdBy: "u_ming",
          createdAt: "2026-08-14T08:00:00Z",
          members: members10,
          expenses: [
            {
              expenseId: "exp_carrefour",
              title: "家樂福採買",
              category: "採買",
              date: "2026-08-14",
              payerId: "m1",
              totalAmount: 4800,
              isSubItemSplit: true,
              subItems: [
                { itemName: "食物零食", amount: 3000, participantIds: [...all10] },
                { itemName: "酒類飲品", amount: 1800, participantIds: [...drinkers6] }
              ],
              createdAt: "2026-08-14T14:20:00Z"
            },
            {
              expenseId: "exp_villa",
              title: "包棟民宿",
              category: "住宿",
              date: "2026-08-14",
              payerId: "m5",
              totalAmount: 15000,
              isSubItemSplit: false,
              subItems: [
                { itemName: "包棟民宿", amount: 15000, participantIds: [...all10] }
              ],
              createdAt: "2026-08-14T15:30:00Z"
            },
            {
              expenseId: "exp_seafood",
              title: "恆春海鮮餐廳",
              category: "餐飲",
              date: "2026-08-15",
              payerId: "m4",
              totalAmount: 3600,
              isSubItemSplit: false,
              subItems: [
                { itemName: "恆春海鮮餐廳", amount: 3600, participantIds: [...seafood8] }
              ],
              createdAt: "2026-08-15T18:45:00Z"
            },
            {
              expenseId: "exp_car",
              title: "租車費用",
              category: "交通",
              date: "2026-08-15",
              payerId: "m2",
              totalAmount: 1200,
              isSubItemSplit: false,
              subItems: [
                { itemName: "租車費用", amount: 1200, participantIds: [...all10] }
              ],
              createdAt: "2026-08-15T09:10:00Z"
            }
          ],
          settlementsPaid: {}
        }
      }
    };
  }

  function loadDb() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seed = createSeedDatabase();
        saveDb(seed);
        return seed;
      }
      return JSON.parse(raw);
    } catch (err) {
      const seed = createSeedDatabase();
      saveDb(seed);
      return seed;
    }
  }

  function saveDb(db) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch (err) {
      console.warn("localStorage 寫入失敗：", err);
    }
  }

  function genId(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  }

  function genInviteCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let out = "";
    for (let i = 0; i < 6; i++) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
    return out;
  }

  function pickColor(index) {
    return AVATAR_PALETTE[index % AVATAR_PALETTE.length];
  }

  const DataService = {
    getDemoAccounts() {
      return DEMO_ACCOUNTS;
    },

    async getCurrentUser() {
      const db = loadDb();
      return db.currentUser;
    },

    async signInDemo(uid) {
      const db = loadDb();
      const account = DEMO_ACCOUNTS.find((a) => a.uid === uid);
      if (!account) throw new Error("找不到指定模擬帳號");
      if (!db.users[uid]) {
        db.users[uid] = {
          uid: account.uid,
          displayName: account.displayName,
          email: account.email,
          avatarColor: account.avatarColor,
          joinedTripIds: Object.keys(db.trips)
        };
      }
      db.currentUser = db.users[uid];
      saveDb(db);
      return db.currentUser;
    },

    async signInCustom(displayName, email) {
      const db = loadDb();
      const cleanName = (displayName || "").trim();
      const cleanEmail = (email || "").trim() || `${Date.now()}@demo.splittrip`;
      if (!cleanName) throw new Error("請輸入顯示名稱");

      const existingUid = Object.keys(db.users).find((k) => db.users[k].email === cleanEmail);
      let user;
      if (existingUid) {
        user = db.users[existingUid];
        user.displayName = cleanName;
      } else {
        const uid = genId("u");
        user = {
          uid,
          displayName: cleanName,
          email: cleanEmail,
          avatarColor: pickColor(Object.keys(db.users).length),
          joinedTripIds: ["trip_kenting_10"]
        };
        db.users[uid] = user;

        // 若示範行程有同名尚未綁定之暫代成員則自動綁定
        const demoTrip = db.trips["trip_kenting_10"];
        if (demoTrip) {
          const guest = demoTrip.members.find((m) => !m.uid && m.name === cleanName);
          if (guest) {
            guest.uid = uid;
          }
        }
      }
      db.currentUser = user;
      saveDb(db);
      return user;
    },

    async signOut() {
      const db = loadDb();
      db.currentUser = null;
      saveDb(db);
    },

    async listTripsForUser(uid) {
      const db = loadDb();
      const user = db.users[uid];
      const joined = new Set((user && user.joinedTripIds) || []);
      return Object.values(db.trips)
        .filter((t) => joined.has(t.tripId) || t.createdBy === uid || t.members.some((m) => m.uid === uid))
        .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
    },

    async getTrip(tripId) {
      const db = loadDb();
      return db.trips[tripId] || null;
    },

    async createTrip({ tripName, dateRange, memberNames, creator }) {
      const db = loadDb();
      const cleanTitle = (tripName || "").trim();
      if (!cleanTitle) throw new Error("請輸入行程名稱");

      const tripId = genId("trip");
      const inviteCode = genInviteCode();

      const names = (memberNames || [])
        .map((n) => n.trim())
        .filter((n) => n.length > 0);

      // 確保建立者在成員名單第一位
      const uniqueNames = [creator.displayName];
      names.forEach((n) => {
        if (!uniqueNames.includes(n)) uniqueNames.push(n);
      });

      const members = uniqueNames.map((name, idx) => ({
        memberId: genId("m"),
        name,
        uid: idx === 0 ? creator.uid : null,
        avatarColor: idx === 0 ? creator.avatarColor : pickColor(idx)
      }));

      const newTrip = {
        tripId,
        tripName: cleanTitle,
        dateRange: (dateRange || "").trim() || "未設定日期",
        inviteCode,
        createdBy: creator.uid,
        createdAt: new Date().toISOString(),
        members,
        expenses: [],
        settlementsPaid: {}
      };

      db.trips[tripId] = newTrip;
      if (db.users[creator.uid]) {
        const list = db.users[creator.uid].joinedTripIds || [];
        if (!list.includes(tripId)) list.push(tripId);
        db.users[creator.uid].joinedTripIds = list;
      }
      saveDb(db);
      return newTrip;
    },

    async joinTripByCode(inviteCode, user) {
      const db = loadDb();
      const code = (inviteCode || "").trim().toUpperCase();
      if (!code) throw new Error("請輸入 6 碼邀請碼");

      const trip = Object.values(db.trips).find((t) => t.inviteCode.toUpperCase() === code);
      if (!trip) throw new Error(`找不到邀請碼「${code}」對應的行程`);

      const alreadyMember = trip.members.find((m) => m.uid === user.uid);
      if (!alreadyMember) {
        const guestByName = trip.members.find((m) => !m.uid && m.name === user.displayName);
        if (guestByName) {
          guestByName.uid = user.uid;
        } else {
          trip.members.push({
            memberId: genId("m"),
            name: user.displayName,
            uid: user.uid,
            avatarColor: user.avatarColor || pickColor(trip.members.length)
          });
        }
      }

      if (db.users[user.uid]) {
        const list = db.users[user.uid].joinedTripIds || [];
        if (!list.includes(trip.tripId)) list.push(trip.tripId);
        db.users[user.uid].joinedTripIds = list;
      }
      saveDb(db);
      return trip;
    },

    async addMembersBatch(tripId, memberNames) {
      const db = loadDb();
      const trip = db.trips[tripId];
      if (!trip) throw new Error("找不到行程");
      const cleaned = (memberNames || [])
        .map((n) => String(n || "").trim())
        .filter(Boolean);
      if (cleaned.length === 0) throw new Error("請輸入至少一個角色名稱");

      const existing = new Set(trip.members.map((m) => m.name));
      const added = [];
      cleaned.forEach((name) => {
        if (!existing.has(name)) {
          existing.add(name);
          const item = {
            memberId: genId("m"),
            name,
            uid: null,
            managedBy: db.currentUser ? db.currentUser.uid : null,
            avatarColor: pickColor(trip.members.length)
          };
          trip.members.push(item);
          added.push(item);
        }
      });

      if (added.length === 0) {
        throw new Error("輸入的角色名稱皆已存在於此行程中");
      }
      saveDb(db);
      return { trip, added };
    },

    async addGuestMember(tripId, memberName) {
      const res = await this.addMembersBatch(tripId, [memberName]);
      return res.trip;
    },

    async renameMember(tripId, memberId, newName) {
      const db = loadDb();
      const trip = db.trips[tripId];
      if (!trip) throw new Error("找不到行程");
      const clean = String(newName || "").trim();
      if (!clean) throw new Error("請輸入新的角色名稱");
      const target = trip.members.find((m) => m.memberId === memberId);
      if (!target) throw new Error("找不到指定角色");
      if (trip.members.some((m) => m.memberId !== memberId && m.name === clean)) {
        throw new Error(`角色名稱「${clean}」已重複`);
      }
      target.name = clean;
      saveDb(db);
      return trip;
    },

    async removeMember(tripId, memberId) {
      const db = loadDb();
      const trip = db.trips[tripId];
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
      trip.members = trip.members.filter((m) => m.memberId !== memberId);
      saveDb(db);
      return trip;
    },

    async deleteTrip(tripId) {
      const db = loadDb();
      if (!db.trips[tripId]) throw new Error("找不到要刪除的行程");
      delete db.trips[tripId];
      Object.values(db.users || {}).forEach((u) => {
        if (Array.isArray(u.joinedTripIds)) {
          u.joinedTripIds = u.joinedTripIds.filter((id) => id !== tripId);
        }
      });
      saveDb(db);
    },

    async saveExpense(tripId, expenseData) {
      const db = loadDb();
      const trip = db.trips[tripId];
      if (!trip) throw new Error("找不到行程");

      const validation = global.SplitTrip.Engine.validateExpense(expenseData);
      if (!validation.valid) {
        throw new Error(validation.errors[0]);
      }

      if (expenseData.expenseId) {
        const idx = trip.expenses.findIndex((e) => e.expenseId === expenseData.expenseId);
        if (idx >= 0) {
          trip.expenses[idx] = {
            ...trip.expenses[idx],
            ...expenseData,
            updatedAt: new Date().toISOString()
          };
        }
      } else {
        trip.expenses.unshift({
          ...expenseData,
          expenseId: genId("exp"),
          createdAt: new Date().toISOString()
        });
      }
      saveDb(db);
      return trip;
    },

    async deleteExpense(tripId, expenseId) {
      const db = loadDb();
      const trip = db.trips[tripId];
      if (!trip) throw new Error("找不到行程");
      trip.expenses = trip.expenses.filter((e) => e.expenseId !== expenseId);
      saveDb(db);
      return trip;
    },

    async toggleSettlementPaid(tripId, transferKey) {
      const db = loadDb();
      const trip = db.trips[tripId];
      if (!trip) throw new Error("找不到行程");
      trip.settlementsPaid = trip.settlementsPaid || {};
      trip.settlementsPaid[transferKey] = !trip.settlementsPaid[transferKey];
      saveDb(db);
      return trip;
    },

    async resetDemoData() {
      const current = await this.getCurrentUser();
      const seed = createSeedDatabase();
      if (current && seed.users[current.uid]) {
        seed.currentUser = seed.users[current.uid];
      }
      saveDb(seed);
      return seed;
    }
  };

  global.SplitTrip = global.SplitTrip || {};
  global.SplitTrip.DataService = DataService;
})(window);
