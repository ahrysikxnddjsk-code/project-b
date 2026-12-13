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
  global.SplitTrip.AiService = {
    SAMPLE_RECEIPTS,
    parseReceiptText
  };
})(window);
