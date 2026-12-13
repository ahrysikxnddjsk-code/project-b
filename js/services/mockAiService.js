/**
 * mockAiService.js — W13 模擬 AI 收據明細解析服務
 * 功能：解析貼上的購物明細文字，將品項智慧歸類為「食物零食（建議全員）」與「酒類飲品（建議特定人員）」，
 * 並計算分類小計與總額，直接回填至彈性拆帳表單。
 * W14 串接真實 AI API 時，僅需替換 parseReceiptText 內部實作為 fetch(CLOUD_FUNCTION_URL)。
 */
(function (global) {
  const ALCOHOL_KEYWORDS = ["酒", "啤酒", "海尼根", "台啤", "朝日", "梅酒", "燒酒", "紅酒", "白酒", "威士忌", "調酒", "沙瓦", "清酒", "高粱", "beer", "wine", "soju", "sake"];

  const SAMPLE_RECEIPTS = [
    {
      label: "範例 1：家樂福大採買（含食物與酒水）",
      title: "家樂福採買",
      category: "採買",
      text: "烤肉肉片組 1680\n洋芋片與餅乾 520\n無酒精飲料與冰塊 800\n海尼根啤酒一手 960\n水果調酒與梅酒 840"
    },
    {
      label: "範例 2：露營烤肉與消夜清單",
      title: "露營食材與飲料採購",
      category: "餐飲",
      text: "和牛與豬五花 2400\n蔬菜與吐司 600\n台啤金牌兩手 900\n韓國燒酒三瓶 600"
    }
  ];

  async function parseReceiptText(rawText, members) {
    // 模擬雲端 AI 推論延遲
    await new Promise((resolve) => setTimeout(resolve, 650));

    const lines = (rawText || "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    if (lines.length === 0) {
      throw new Error("請輸入或貼上至少一行購物明細（格式範例：洋芋片 300）");
    }

    let foodSum = 0;
    let alcoholSum = 0;
    const foodItems = [];
    const alcoholItems = [];

    lines.forEach((line) => {
      const match = line.match(/(.+?)\s*[：:$NTnt\s]+(\d+(?:\.\d+)?)$/);
      let name = line;
      let price = 0;

      if (match) {
        name = match[1].trim();
        price = Number(match[2]);
      } else {
        const numMatch = line.match(/(\d+(?:\.\d+)?)/);
        if (numMatch) {
          price = Number(numMatch[1]);
          name = line.replace(numMatch[0], "").trim() || "未命名品項";
        }
      }

      if (!Number.isFinite(price) || price <= 0) return;

      const lower = name.toLowerCase();
      const isAlcohol = ALCOHOL_KEYWORDS.some((kw) => lower.includes(kw));
      if (isAlcohol) {
        alcoholSum += price;
        alcoholItems.push(`${name}($${price})`);
      } else {
        foodSum += price;
        foodItems.push(`${name}($${price})`);
      }
    });

    if (foodSum <= 0 && alcoholSum <= 0) {
      throw new Error("無法從文字中辨識有效金額，請確認每行包含品項名稱與數字金額（例：烤肉食材 1500）");
    }

    const allIds = members.map((m) => m.memberId);
    // 模擬預設 6 位喝酒成員（若不足 6 人則取前一半）
    const suggestedDrinkerCount = Math.min(allIds.length, Math.max(1, allIds.length >= 6 ? 6 : Math.ceil(allIds.length / 2)));
    const suggestedDrinkerIds = allIds.slice(0, suggestedDrinkerCount);

    const subItems = [];
    if (foodSum > 0) {
      subItems.push({
        itemName: "食物零食（全員）",
        amount: Math.round(foodSum * 100) / 100,
        participantIds: allIds,
        note: foodItems.join("、")
      });
    }
    if (alcoholSum > 0) {
      subItems.push({
        itemName: "酒類飲品（指定分攤）",
        amount: Math.round(alcoholSum * 100) / 100,
        participantIds: suggestedDrinkerIds,
        note: alcoholItems.join("、")
      });
    }

    const totalAmount = Math.round((foodSum + alcoholSum) * 100) / 100;

    return {
      totalAmount,
      isSubItemSplit: subItems.length > 1,
      subItems,
      summary: `AI 已辨識 ${foodItems.length + alcoholItems.length} 筆品項，歸類為 ${subItems.length} 組拆帳子項目。`
    };
  }

  global.SplitTrip = global.SplitTrip || {};

  async function askTripAssistant(question, trip, settlement, currentUser) {
    await new Promise((resolve) => setTimeout(resolve, 420));
    const q = (question || "").trim();
    const Engine = global.SplitTrip.Engine;
    const nameOf = (id) => (trip.members.find((m) => m.memberId === id)?.name || "未知");

    if (/(刪除|刪掉|清空|修改|竄改|移除|幫我記|直接扣款|轉帳出去)/.test(q)) {
      return "為了保障團隊帳目安全，「AI 分帳小幫手」僅具備唯讀查詢與分析權限，無法幫您新增、修改或刪除任何花費紀錄。請您手動透過介面按鈕操作確認。";
    }

    const myMember = trip.members.find((m) => m.uid === currentUser.uid || m.name === currentUser.displayName);
    const myBal = myMember ? settlement.memberBalances.find((b) => b.memberId === myMember.memberId) : null;

    if (/(我|自己).*(付|收|多少|餘額|給誰)/.test(q) && myBal) {
      const myOut = settlement.transfers.filter((t) => t.fromMemberId === myMember.memberId);
      const myIn = settlement.transfers.filter((t) => t.toMemberId === myMember.memberId);
      let detail = `【${myBal.name} 的個人帳務摘要】\n• 總墊付：${Engine.formatCurrency(myBal.paid)}\n• 總應攤：${Engine.formatCurrency(myBal.owed)}\n• 淨餘額：${myBal.net >= 0 ? "+" : ""}${Engine.formatCurrency(myBal.net)}\n`;
      if (myOut.length > 0) {
        detail += "\n您需要轉出：\n" + myOut.map((t) => `- 轉給 ${nameOf(t.toMemberId)}：${Engine.formatCurrency(t.amount)}`).join("\n");
      }
      if (myIn.length > 0) {
        detail += "\n您將收到：\n" + myIn.map((t) => `- 來自 ${nameOf(t.fromMemberId)}：${Engine.formatCurrency(t.amount)}`).join("\n");
      }
      if (myOut.length === 0 && myIn.length === 0) detail += "\n目前帳目已完全結清！";
      return detail;
    }

    if (/(家樂福|酒|子項目|拆帳)/.test(q)) {
      const subExps = trip.expenses.filter((e) => e.isSubItemSplit);
      if (subExps.length === 0) return "目前行程中尚未有「子項目彈性拆帳」的花費紀錄。";
      return subExps.map((e) => {
        const parts = e.subItems.map((s) => `  - ${s.itemName}：${Engine.formatCurrency(s.amount)}（${s.participantIds.length} 人平分，每人 ${Engine.formatCurrency(s.amount / s.participantIds.length)}）`).join("\n");
        return `「${e.title}」共 ${Engine.formatCurrency(e.totalAmount)}（墊付人：${nameOf(e.payerId)}）：\n${parts}`;
      }).join("\n\n");
    }

    if (/(最大|最多|最高|花最多|墊最多)/.test(q)) {
      const topExp = [...trip.expenses].sort((a, b) => b.totalAmount - a.totalAmount)[0];
      const topPayer = [...settlement.memberBalances].sort((a, b) => b.paid - a.paid)[0];
      return `本行程目前總花費為 ${Engine.formatCurrency(settlement.totalTripAmount)}：\n• 單筆最高花費：${topExp ? `「${topExp.title}」${Engine.formatCurrency(topExp.totalAmount)}` : "尚無"}\n• 代墊金額最高成員：${topPayer ? `${topPayer.name}（共代墊 ${Engine.formatCurrency(topPayer.paid)}）` : "尚無"}`;
    }

    return `「${trip.tripName}」目前共有 ${trip.members.length} 位成員、${trip.expenses.length} 筆花費，總金額 ${Engine.formatCurrency(settlement.totalTripAmount)}。最佳化結算僅需 ${settlement.transfers.length} 筆轉帳（已減少 ${settlement.savedTransferCount} 筆冗餘轉帳）。您可以問我：「我要給誰多少錢？」、「家樂福怎麼拆帳？」或「誰墊最多錢？」。`;
  }

  global.SplitTrip.AiService = {
    isCloudAi: false,
    SAMPLE_RECEIPTS,
    parseReceiptText,
    askTripAssistant
  };
})(window);
