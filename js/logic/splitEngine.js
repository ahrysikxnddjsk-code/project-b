/**
 * splitEngine.js — 旅帳通 SplitTrip 核心計算與結算演算法（純邏輯層）
 * 職責：
 * 1. 單筆花費驗證（一般平分 / 子項目彈性拆帳防呆檢核）
 * 2. 計算單筆與全行程每位成員之總墊付、總應攤與淨餘額
 * 3. Greedy Cash Flow Minimization 最小化轉帳次數演算法（最多 N-1 筆）
 * 4. 匯出文字結算通知與 CSV 報表
 */
(function (global) {
  const EPSILON = 0.01;

  function roundMoney(num) {
    return Math.round((Number(num) + Number.EPSILON) * 100) / 100;
  }

  function formatCurrency(num) {
    const val = roundMoney(num);
    const isInt = Math.abs(val - Math.round(val)) < 0.005;
    return "NT$ " + (isInt ? Math.round(val) : val).toLocaleString("zh-TW", {
      minimumFractionDigits: isInt ? 0 : 2,
      maximumFractionDigits: 2
    });
  }

  /**
   * 驗證花費表單資料（AC-02 防呆規格）
   */
  function validateExpense(expense) {
    const errors = [];
    if (!expense.title || !expense.title.trim()) {
      errors.push("請輸入消費標題");
    }
    const total = roundMoney(expense.totalAmount);
    if (!Number.isFinite(total) || total <= 0) {
      errors.push("總金額必須大於 0");
    }
    if (!expense.payerId) {
      errors.push("請選擇墊付人");
    }
    if (!Array.isArray(expense.subItems) || expense.subItems.length === 0) {
      errors.push("至少需要一筆分攤項目");
    } else {
      let subSum = 0;
      expense.subItems.forEach((sub, idx) => {
        const amt = roundMoney(sub.amount);
        if (!Number.isFinite(amt) || amt <= 0) {
          errors.push(`子項目 ${idx + 1}「${sub.itemName || "未命名"}」金額必須大於 0`);
        } else {
          subSum = roundMoney(subSum + amt);
        }
        if (!Array.isArray(sub.participantIds) || sub.participantIds.length === 0) {
          errors.push(`子項目 ${idx + 1}「${sub.itemName || "未命名"}」尚未勾選任何分攤人員`);
        }
      });

      if (Math.abs(roundMoney(subSum - total)) > EPSILON) {
        const diff = roundMoney(total - subSum);
        if (diff > 0) {
          errors.push(`子項目加總（${formatCurrency(subSum)}）與總金額差額尚有 ${formatCurrency(diff)} 未分配`);
        } else {
          errors.push(`子項目加總（${formatCurrency(subSum)}）超出總金額 ${formatCurrency(Math.abs(diff))}`);
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * 計算單筆花費中，每位成員的應攤金額（含精度尾差修正，確保總和 === totalAmount）
   */
  function calculateExpenseShares(expense) {
    const shares = {};
    (expense.subItems || []).forEach((sub) => {
      const ids = sub.participantIds || [];
      if (ids.length === 0) return;
      const amtCents = Math.round(Number(sub.amount) * 100);
      const baseCents = Math.floor(amtCents / ids.length);
      let remainder = amtCents - baseCents * ids.length;

      ids.forEach((pid) => {
        const extra = remainder > 0 ? 1 : 0;
        if (remainder > 0) remainder -= 1;
        shares[pid] = roundMoney((shares[pid] || 0) + (baseCents + extra) / 100);
      });
    });
    return shares;
  }

  /**
   * 計算全行程所有成員之財務摘要與最佳化結算轉帳清單
   */
  function calculateTripSettlement(members, expenses) {
    const paidMap = {};
    const owedMap = {};
    let totalTripAmount = 0;
    let rawPairCount = 0;

    members.forEach((m) => {
      paidMap[m.memberId] = 0;
      owedMap[m.memberId] = 0;
    });

    expenses.forEach((exp) => {
      const total = roundMoney(exp.totalAmount);
      totalTripAmount = roundMoney(totalTripAmount + total);
      if (paidMap[exp.payerId] !== undefined) {
        paidMap[exp.payerId] = roundMoney(paidMap[exp.payerId] + total);
      }

      const shares = calculateExpenseShares(exp);
      Object.keys(shares).forEach((pid) => {
        if (owedMap[pid] !== undefined) {
          owedMap[pid] = roundMoney(owedMap[pid] + shares[pid]);
        }
        if (pid !== exp.payerId && shares[pid] > EPSILON) {
          rawPairCount += 1;
        }
      });
    });

    const memberBalances = members.map((m) => {
      const paid = roundMoney(paidMap[m.memberId] || 0);
      const owed = roundMoney(owedMap[m.memberId] || 0);
      const net = roundMoney(paid - owed);
      return {
        memberId: m.memberId,
        name: m.name,
        avatarColor: m.avatarColor || "#0d9488",
        paid,
        owed,
        net
      };
    });

    // Greedy Cash Flow Minimization（最大欠款人配對最大應收人）
    const debtors = memberBalances
      .filter((b) => b.net < -EPSILON)
      .map((b) => ({ memberId: b.memberId, amount: roundMoney(-b.net) }));

    const creditors = memberBalances
      .filter((b) => b.net > EPSILON)
      .map((b) => ({ memberId: b.memberId, amount: roundMoney(b.net) }));

    const transfers = [];
    while (debtors.length > 0 && creditors.length > 0) {
      debtors.sort((a, b) => b.amount - a.amount);
      creditors.sort((a, b) => b.amount - a.amount);

      const d = debtors[0];
      const c = creditors[0];
      const amt = roundMoney(Math.min(d.amount, c.amount));

      if (amt > EPSILON) {
        transfers.push({
          key: `${d.memberId}__${c.memberId}`,
          fromMemberId: d.memberId,
          toMemberId: c.memberId,
          amount: amt
        });
      }

      d.amount = roundMoney(d.amount - amt);
      c.amount = roundMoney(c.amount - amt);

      if (d.amount <= EPSILON) debtors.shift();
      if (c.amount <= EPSILON) creditors.shift();
    }

    const netSum = roundMoney(memberBalances.reduce((acc, b) => acc + b.net, 0));

    return {
      totalTripAmount,
      memberBalances,
      transfers,
      rawPairCount,
      savedTransferCount: Math.max(0, rawPairCount - transfers.length),
      netSum
    };
  }

  /**
   * 產生適合貼到 LINE 群組的結算文字摘要
   */
  function buildSummaryText(trip, settlement, paidKeysMap) {
    const nameOf = (id) => {
      const m = trip.members.find((x) => x.memberId === id);
      return m ? m.name : "未知成員";
    };
    const lines = [
      `【旅帳通 SplitTrip 結算通知】`,
      `行程：${trip.tripName}（${trip.dateRange || "未指定日期"}）`,
      `總花費：${formatCurrency(settlement.totalTripAmount)}（共 ${trip.members.length} 人）`,
      `--------------------------------`,
      `最佳化轉帳清單（共 ${settlement.transfers.length} 筆，已簡化 ${settlement.savedTransferCount} 筆冗餘轉帳）：`
    ];
    if (settlement.transfers.length === 0) {
      lines.push("全員帳目已平衡，無須轉帳！");
    } else {
      settlement.transfers.forEach((t, idx) => {
        const isPaid = !!(paidKeysMap && paidKeysMap[t.key]);
        lines.push(`${idx + 1}. ${nameOf(t.fromMemberId)} ➔ ${nameOf(t.toMemberId)}：${formatCurrency(t.amount)}${isPaid ? " [已還款]" : ""}`);
      });
    }
    return lines.join("\n");
  }

  /**
   * 產生 CSV 報表字串（含 UTF-8 BOM 以確保 Excel 正確顯示繁體中文）
   */
  function buildSettlementCsv(trip, settlement, paidKeysMap) {
    const nameOf = (id) => {
      const m = trip.members.find((x) => x.memberId === id);
      return m ? m.name : "";
    };
    const rows = [
      ["行程名稱", trip.tripName, "總花費", settlement.totalTripAmount],
      [],
      ["【一、個人收支明細】"],
      ["成員姓名", "總墊付金額", "總應攤金額", "淨餘額(+應收/-應付)"]
    ];
    settlement.memberBalances.forEach((b) => {
      rows.push([b.name, b.paid, b.owed, b.net]);
    });
    rows.push([]);
    rows.push(["【二、最佳化結算轉帳清單】"]);
    rows.push(["付款人", "收款人", "應轉金額", "還款狀態"]);
    settlement.transfers.forEach((t) => {
      const isPaid = !!(paidKeysMap && paidKeysMap[t.key]);
      rows.push([nameOf(t.fromMemberId), nameOf(t.toMemberId), t.amount, isPaid ? "已還款" : "待轉帳"]);
    });

    const csvBody = rows
      .map((r) => r.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\r\n");
    return "\uFEFF" + csvBody;
  }

  global.SplitTrip = global.SplitTrip || {};
  global.SplitTrip.Engine = {
    roundMoney,
    formatCurrency,
    validateExpense,
    calculateExpenseShares,
    calculateTripSettlement,
    buildSummaryText,
    buildSettlementCsv
  };
})(window);
