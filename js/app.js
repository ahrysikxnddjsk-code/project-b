/**
 * app.js — 旅帳通 SplitTrip 應用控制層
 * 職責：管理前端狀態、綁定事件、呼叫 DataService / AiService / Engine 並觸發 Renderers 更新畫面。
 */
(function (global) {
  const getServices = () => global.SplitTrip;
  const { Engine, Renderers } = global.SplitTrip;
  const appEl = document.getElementById("app");
  const modalRoot = document.getElementById("modal-root");
  const toastRoot = document.getElementById("toast-root");

  const state = {
    user: null,
    trips: [],
    currentTrip: null,
    activeTab: "overview",       // overview | editor | settlement | members
    categoryFilter: "全部",
    settleSubTab: "transfers",   // transfers | balances
    draft: null,
    chatHistory: [],
    activeMemberId: null
  };


  function getSavedRolesKey() {
    const uid = state.user ? state.user.uid : "guest";
    return `splittrip_saved_roles_v1_${uid}`;
  }

  function loadSavedRoles() {
    try {
      const raw = localStorage.getItem(getSavedRolesKey());
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function saveRolesList(names) {
    const unique = Array.from(new Set((names || []).map((n) => String(n || "").trim()).filter(Boolean)));
    try {
      localStorage.setItem(getSavedRolesKey(), JSON.stringify(unique));
    } catch (_) {}
    return unique;
  }

  function getActiveMember(trip) {
    if (!trip || !trip.members || trip.members.length === 0) return null;
    if (state.activeMemberId) {
      const found = trip.members.find((m) => m.memberId === state.activeMemberId);
      if (found) return found;
    }
    const mine = state.user
      ? trip.members.find((m) => m.uid === state.user.uid || m.name === state.user.displayName)
      : null;
    const chosen = mine || trip.members[0];
    state.activeMemberId = chosen ? chosen.memberId : null;
    return chosen;
  }

  function todayStr() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  async function copyTextToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await copyTextToClipboard(text);
        return;
      } catch (_) {}
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }

  function showToast(message, type = "default") {
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.textContent = message;
    toastRoot.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 2600);
  }

  function openModal(innerHtml) {
    modalRoot.innerHTML = `<div class="modal-panel">${innerHtml}</div>`;
    modalRoot.classList.remove("hidden");
  }

  function closeModal() {
    modalRoot.classList.add("hidden");
    modalRoot.innerHTML = "";
  }

  function createFreshDraft(trip, existingExpense = null) {
    const allIds = trip.members.map((m) => m.memberId);
    const activeM = getActiveMember(trip);
    const defaultPayerId = activeM ? activeM.memberId : (trip.members[0]?.memberId || "");

    if (existingExpense) {
      return {
        expenseId: existingExpense.expenseId,
        title: existingExpense.title,
        totalAmount: existingExpense.totalAmount,
        payerId: existingExpense.payerId,
        category: existingExpense.category || "採買",
        date: existingExpense.date || todayStr(),
        isSubItemSplit: !!existingExpense.isSubItemSplit,
        subItems: existingExpense.subItems.map((s) => ({
          itemName: s.itemName,
          amount: s.amount,
          participantIds: [...s.participantIds]
        }))
      };
    }

    return {
      expenseId: null,
      title: "",
      totalAmount: "",
      payerId: defaultPayerId,
      category: "採買",
      date: todayStr(),
      isSubItemSplit: false,
      subItems: [
        { itemName: "全員平分", amount: "", participantIds: [...allIds] }
      ]
    };
  }

  function render() {
    if (!state.user) {
      appEl.innerHTML = Renderers.renderLoginView(getServices().DataService.getDemoAccounts(), global.SplitTrip.BackendMode === 'firebase');
      return;
    }

    if (!state.currentTrip) {
      appEl.innerHTML = Renderers.renderHubView(state.user, state.trips, loadSavedRoles());
      return;
    }

    if (state.activeTab === "editor" && !state.draft) {
      state.draft = createFreshDraft(state.currentTrip);
    }

    const settlement = Engine.calculateTripSettlement(
      state.currentTrip.members,
      state.currentTrip.expenses
    );

    const activeMember = getActiveMember(state.currentTrip);
    appEl.innerHTML = Renderers.renderTripShell({
      user: state.user,
      trip: state.currentTrip,
      activeTab: state.activeTab,
      settlement,
      categoryFilter: state.categoryFilter,
      draft: state.draft,
      settleSubTab: state.settleSubTab,
      activeMember
    });
  }

  async function refreshTripsAndCurrent(keepTripId = null) {
    if (!state.user) return;
    state.trips = await getServices().DataService.listTripsForUser(state.user.uid);
    const targetId = keepTripId || (state.currentTrip && state.currentTrip.tripId);
    if (targetId) {
      state.currentTrip = await getServices().DataService.getTrip(targetId);
    }
    render();
  }

  // ---------- 彈窗介面 ----------
  function showCreateTripModal() {
    const savedRoles = loadSavedRoles();
    openModal(`
      <div class="modal-header">
        <h3>建立新行程帳本</h3>
        <button type="button" class="icon-btn" data-action="close-modal">✕</button>
      </div>
      <form id="create-trip-form">
        <div class="form-group">
          <label class="form-label" for="new-trip-name">行程名稱 *</label>
          <input id="new-trip-name" class="form-input" type="text" placeholder="例如：宜蘭兩天一夜露營" required />
        </div>
        <div class="form-group">
          <label class="form-label" for="new-trip-date">日期區間</label>
          <input id="new-trip-date" class="form-input" type="text" placeholder="例如：2026/09/10 - 09/11" />
        </div>
        <div class="form-group">
          <div class="inline-label-row">
            <label class="form-label" for="new-trip-members">建立同行角色（逗號或換行分隔，朋友免下載程式）</label>
            ${savedRoles.length > 0 ? `<button type="button" class="link-btn" data-action="fill-saved-roles-create">一鍵帶入常用角色(${savedRoles.length})</button>` : ""}
          </div>
          <textarea id="new-trip-members" class="form-textarea" placeholder="小華, 阿傑, 美玲, 大衛&#10;（系統會自動包含您自己，建立後也能隨時增減角色）"></textarea>
          ${savedRoles.length > 0 ? `
            <div class="saved-roles-bar">
              ${savedRoles.map((r) => `<button type="button" class="saved-role-chip" data-action="append-role-to-create" data-role-name="${Renderers.esc(r)}">＋ ${Renderers.esc(r)}</button>`).join("")}
            </div>
          ` : ""}
        </div>
        <label style="display:flex;align-items:center;gap:8px;font-size:13px;color:var(--text-secondary);cursor:pointer;">
          <input type="checkbox" id="save-roles-checkbox" checked />
          <span>將上述角色同步存進我的「常用角色庫」，下次開團免重打</span>
        </label>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" data-action="close-modal">取消</button>
          <button type="submit" class="btn btn-primary">建立行程</button>
        </div>
      </form>
    `);
  }

  function showJoinTripModal() {
    openModal(`
      <div class="modal-header">
        <h3>輸入邀請碼加入行程</h3>
        <button type="button" class="icon-btn" data-action="close-modal">✕</button>
      </div>
      <form id="join-trip-form">
        <div class="form-group">
          <label class="form-label" for="join-code-input">6 碼行程邀請碼 *</label>
          <input id="join-code-input" class="form-input" type="text" maxlength="8" placeholder="示範行程邀請碼：KT2026" style="text-transform:uppercase;letter-spacing:2px;font-weight:700;" required />
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" data-action="close-modal">取消</button>
          <button type="submit" class="btn btn-primary">加入行程</button>
        </div>
      </form>
    `);
  }

  function showAddMemberModal() {
    const savedRoles = loadSavedRoles();
    const existingNames = new Set((state.currentTrip?.members || []).map((m) => m.name));
    const availableSaved = savedRoles.filter((r) => !existingNames.has(r));

    openModal(`
      <div class="modal-header">
        <h3>新增行程角色（可一次建多位）</h3>
        <button type="button" class="icon-btn" data-action="close-modal">✕</button>
      </div>
      <form id="add-member-form">
        <div class="form-group">
          <label class="form-label" for="guest-member-names">角色名稱（用逗號、頓號或換行分隔，一次可建多位）*</label>
          <textarea id="guest-member-names" class="form-textarea" placeholder="例如：&#10;小琪、阿明、怡君&#10;或每行輸入一個名字" required></textarea>
          ${availableSaved.length > 0 ? `
            <div style="font-size:12px;color:var(--text-muted);margin-top:8px;">從常用角色庫快速點選加入：</div>
            <div class="saved-roles-bar">
              ${availableSaved.map((r) => `<button type="button" class="saved-role-chip" data-action="append-role-to-add" data-role-name="${Renderers.esc(r)}">＋ ${Renderers.esc(r)}</button>`).join("")}
            </div>
          ` : ""}
        </div>
        <p style="font-size:12.5px;color:var(--text-muted);margin:0;">
          建立的角色由您的帳號統一管理，朋友不需要下載程式或登入就能一起拆帳與結算！
        </p>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" data-action="close-modal">取消</button>
          <button type="submit" class="btn btn-primary">確認新增角色</button>
        </div>
      </form>
    `);
  }

  function showRenameMemberModal(memberId, currentName) {
    openModal(`
      <div class="modal-header">
        <h3>修改角色名稱</h3>
        <button type="button" class="icon-btn" data-action="close-modal">✕</button>
      </div>
      <form id="rename-member-form" data-member-id="${Renderers.esc(memberId)}">
        <div class="form-group">
          <label class="form-label" for="rename-member-input">新的角色名稱 *</label>
          <input id="rename-member-input" class="form-input" type="text" value="${Renderers.esc(currentName)}" required />
        </div>
        <p style="font-size:12.5px;color:var(--text-muted);margin:0;">修改後，此角色在所有既有花費與結算明細上的名稱會自動同步更新。</p>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" data-action="close-modal">取消</button>
          <button type="submit" class="btn btn-primary">儲存新名稱</button>
        </div>
      </form>
    `);
  }

  function showSavedRolesModal() {
    const roles = loadSavedRoles();
    openModal(`
      <div class="modal-header">
        <h3>👤 我的常用角色庫（單帳號跨行程複用）</h3>
        <button type="button" class="icon-btn" data-action="close-modal">✕</button>
      </div>
      <p style="font-size:13px;color:var(--text-secondary);margin-top:0;">
        事先存好常一起出遊的朋友角色名稱，以後建立新行程時只要按一下就能全部帶入，不用所有人下載程式！
      </p>
      <form id="saved-roles-form">
        <div class="form-group">
          <label class="form-label" for="saved-roles-textarea">常用角色名單（以逗號、頓號或換行分隔）</label>
          <textarea id="saved-roles-textarea" class="form-textarea" placeholder="小華, 阿傑, 美玲, 大衛, 婷婷">${Renderers.esc(roles.join("、"))}</textarea>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" data-action="close-modal">取消</button>
          <button type="submit" class="btn btn-primary">儲存常用角色庫</button>
        </div>
      </form>
    `);
  }

  function showConfirmDeleteTripModal(tripId) {
    const trip = (state.currentTrip && state.currentTrip.tripId === tripId)
      ? state.currentTrip
      : state.trips.find((t) => t.tripId === tripId);
    if (!trip) return;
    openModal(`
      <div class="modal-header">
        <h3 style="color:var(--negative);">⚠️ 確認刪除行程</h3>
        <button type="button" class="icon-btn" data-action="close-modal">✕</button>
      </div>
      <p style="font-size:14px;line-height:1.6;margin-top:0;">
        確定要永久刪除行程<strong>「${Renderers.esc(trip.tripName)}」</strong>嗎？<br/>
        這將會一併移除裡面的 <strong>${trip.expenses.length} 筆花費明細</strong> 與結算紀錄，刪除後無法復原。
      </p>
      <div class="modal-footer">
        <button type="button" class="btn btn-secondary" data-action="close-modal">先不要</button>
        <button type="button" class="btn btn-danger" data-action="execute-delete-trip" data-trip-id="${Renderers.esc(trip.tripId)}">確定永久刪除</button>
      </div>
    `);
  }

  function showAccountMenuModal() {
    const demos = getServices().DataService.getDemoAccounts();
    openModal(`
      <div class="modal-header">
        <h3>帳號與視角切換</h3>
        <button type="button" class="icon-btn" data-action="close-modal">✕</button>
      </div>
      <div style="display:flex;align-items:center;gap:12px;padding:12px;background:var(--bg-subtle);border-radius:12px;margin-bottom:14px;">
        ${Renderers.avatarHtml(state.user.displayName, state.user.avatarColor, "avatar-lg")}
        <div>
          <div style="font-weight:800;font-size:16px;">${Renderers.esc(state.user.displayName)}</div>
          <div style="font-size:12.5px;color:var(--text-muted);">${Renderers.esc(state.user.email)}</div>
        </div>
      </div>
      ${demos.length > 0 ? `<div class="quick-accounts-label" style="margin-top:8px;">快速切換其他成員視角（驗證個人收支顯示）：</div>
      <div class="quick-account-grid">` : `<div style="display:none"><div>`}
        ${demos.map((acc) => `
          <button type="button" class="quick-account-btn" data-action="switch-demo-user" data-uid="${Renderers.esc(acc.uid)}">
            ${Renderers.avatarHtml(acc.displayName, acc.avatarColor, "avatar-sm")}
            <div>
              <span class="qa-name">${Renderers.esc(acc.displayName)}</span>
              <span class="qa-role">${Renderers.esc(acc.roleHint)}</span>
            </div>
          </button>
        `).join("")}
      </div></div>
      <div class="modal-footer">
        <button type="button" class="btn btn-danger-ghost" data-action="logout">登出帳號</button>
        <button type="button" class="btn btn-secondary" data-action="close-modal">關閉</button>
      </div>
    `);
  }

  function showExpenseDetailModal(expenseId) {
    const trip = state.currentTrip;
    const exp = trip.expenses.find((e) => e.expenseId === expenseId);
    if (!exp) return;
    const nameOf = (id) => (trip.members.find((m) => m.memberId === id)?.name || "未知");
    const shares = Engine.calculateExpenseShares(exp);

    openModal(`
      <div class="modal-header">
        <h3>${Renderers.CATEGORY_ICONS[exp.category] || "🧾"} ${Renderers.esc(exp.title)}</h3>
        <button type="button" class="icon-btn" data-action="close-modal">✕</button>
      </div>
      <div style="background:var(--primary-tint);padding:14px;border-radius:12px;margin-bottom:14px;">
        <div style="font-size:12.5px;color:var(--text-muted);">總金額 · 墊付人：${Renderers.esc(nameOf(exp.payerId))} · ${Renderers.esc(exp.date || "")}</div>
        <div style="font-size:26px;font-weight:800;color:var(--primary-dark);">${Engine.formatCurrency(exp.totalAmount)}</div>
      </div>

      <div style="font-size:13.5px;font-weight:800;margin-bottom:8px;">分攤項目明細</div>
      ${exp.subItems.map((sub) => {
        const per = sub.participantIds.length > 0 ? Engine.formatCurrency(sub.amount / sub.participantIds.length) : "-";
        return `
          <div style="padding:10px 12px;border:1px solid var(--border);border-radius:10px;margin-bottom:8px;background:var(--bg-subtle);">
            <div style="display:flex;justify-content:space-between;font-weight:700;">
              <span>${Renderers.esc(sub.itemName)}</span>
              <span>${Engine.formatCurrency(sub.amount)}</span>
            </div>
            <div style="font-size:12px;color:var(--text-muted);margin-top:4px;">
              ${sub.participantIds.length} 人平分（每人 ${per}）：${sub.participantIds.map(nameOf).join("、")}
            </div>
          </div>
        `;
      }).join("")}

      <div style="font-size:13.5px;font-weight:800;margin:12px 0 8px;">本筆各成員應攤總計</div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;">
        ${Object.keys(shares).map((pid) => `
          <span class="split-tag">${Renderers.esc(nameOf(pid))}：${Engine.formatCurrency(shares[pid])}</span>
        `).join("")}
      </div>

      <div class="modal-footer">
        <button type="button" class="btn btn-danger-ghost" data-action="delete-expense" data-expense-id="${Renderers.esc(exp.expenseId)}">刪除</button>
        <button type="button" class="btn btn-primary" data-action="edit-expense" data-expense-id="${Renderers.esc(exp.expenseId)}">編輯花費</button>
      </div>
    `);
  }


  function showAiAssistantModal() {
    const isCloudAi = !!(getServices().AiService && getServices().AiService.isCloudAi);
    if (state.chatHistory.length === 0) {
      state.chatHistory.push({
        role: "bot",
        text: `嗨 ${getActiveMember(state.currentTrip)?.name || state.user.displayName}！我是「旅帳通 AI 分帳小幫手」。我可以依據「${state.currentTrip.tripName}」的帳目回答問題，例如誰要給誰多少錢、家樂福怎麼拆帳等。`
      });
    }
    const msgsHtml = state.chatHistory.map((m) => `
      <div class="chat-msg ${m.role}">${Renderers.esc(m.text)}</div>
    `).join("");

    openModal(`
      <div class="modal-header">
        <h3>✨ AI 分帳小幫手 ${isCloudAi ? "(Gemini)" : "(本地降級)"}</h3>
        <button type="button" class="icon-btn" data-action="close-modal">✕</button>
      </div>
      <div class="ai-disclaimer">
        唯讀查詢保護：提問時會將本行程帳目摘要傳送至 ${isCloudAi ? "Google Gemini（透過 Firebase AI Logic）" : "本地分析引擎"}；小幫手不會自動新增、修改或刪除任何資料。
      </div>
      <div id="ai-chat-box" class="chat-box">${msgsHtml}</div>
      <div class="chat-chips">
        <button type="button" class="chat-chip" data-action="quick-ai-q" data-q="我要給誰多少錢，或會收到多少錢？">我要給誰多少錢？</button>
        <button type="button" class="chat-chip" data-action="quick-ai-q" data-q="家樂福採買的子項目怎麼拆帳？">家樂福怎麼拆帳？</button>
        <button type="button" class="chat-chip" data-action="quick-ai-q" data-q="目前誰墊最多錢？最大筆花費是哪一筆？">誰墊最多錢？</button>
        <button type="button" class="chat-chip" data-action="quick-ai-q" data-q="幫我刪除所有花費">測試安全邊界：刪除花費</button>
      </div>
      <form id="ai-chat-form" style="display:flex;gap:8px;">
        <input id="ai-chat-input" class="form-input" type="text" placeholder="詢問帳目問題，例如：我應付多少？" required />
        <button type="submit" id="ai-chat-send" class="btn btn-primary">送出</button>
      </form>
    `);
    const box = document.getElementById("ai-chat-box");
    if (box) box.scrollTop = box.scrollHeight;
  }

  function showAiReceiptModal() {
    openModal(`
      <div class="modal-header">
        <h3>✨ AI 收據明細解析（W13 模擬服務）</h3>
        <button type="button" class="icon-btn" data-action="close-modal">✕</button>
      </div>
      <p style="font-size:13px;color:var(--text-secondary);margin-top:0;">
        貼上賣場收據或購物清單文字，AI 會自動區分「食物零食（全員）」與「酒類飲品（指定分攤）」，並直接填入子項目彈性拆帳表單。
      </p>
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;">
        ${getServices().AiService.SAMPLE_RECEIPTS.map((s, idx) => `
          <button type="button" class="btn btn-outline btn-sm" data-action="fill-ai-sample" data-sample-idx="${idx}">${Renderers.esc(s.label)}</button>
        `).join("")}
      </div>
      <form id="ai-parse-form">
        <div class="form-group">
          <label class="form-label" for="ai-receipt-input">收據 / 購物清單文字（每行一項：品名 金額）</label>
          <textarea id="ai-receipt-input" class="form-textarea" placeholder="烤肉肉片組 1680&#10;洋芋片 520&#10;海尼根啤酒一手 960" required></textarea>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" data-action="close-modal">取消</button>
          <button type="submit" id="ai-submit-btn" class="btn btn-primary">開始 AI 智慧拆帳</button>
        </div>
      </form>
    `);
  }

  // ---------- 同步草稿輸入 ----------
  function syncDraftInputsFromDom() {
    if (state.activeTab !== "editor" || !state.draft) return;
    const titleEl = document.getElementById("exp-title");
    const totalEl = document.getElementById("exp-total");
    const payerEl = document.getElementById("exp-payer");
    const catEl = document.getElementById("exp-category");
    const dateEl = document.getElementById("exp-date");
    if (titleEl) state.draft.title = titleEl.value;
    if (totalEl) state.draft.totalAmount = totalEl.value === "" ? "" : Number(totalEl.value);
    if (payerEl) state.draft.payerId = payerEl.value;
    if (catEl) state.draft.category = catEl.value;
    if (dateEl) state.draft.date = dateEl.value;

    document.querySelectorAll("[data-field='sub-name']").forEach((el) => {
      const idx = Number(el.dataset.idx);
      if (state.draft.subItems[idx]) state.draft.subItems[idx].itemName = el.value;
    });
    document.querySelectorAll("[data-field='sub-amount']").forEach((el) => {
      const idx = Number(el.dataset.idx);
      if (state.draft.subItems[idx]) {
        state.draft.subItems[idx].amount = el.value === "" ? "" : Number(el.value);
      }
    });
  }

  // ---------- 全域事件委派 ----------
  document.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) {
      if (e.target === modalRoot) closeModal();
      return;
    }

    const action = btn.dataset.action;

    try {
      if (action === "close-modal") {
        closeModal();
        return;
      }

      if (action === "google-login") {
        state.user = await getServices().DataService.signInWithGoogle();
        await refreshTripsAndCurrent();
        showToast(`已透過 Google 登入：${state.user.displayName}`, "success");
        return;
      }

      if (action === "create-cloud-sample") {
        showToast("正在建立雲端示範行程...");
        const trip = await getServices().DataService.createSampleTripForUser(state.user);
        await refreshTripsAndCurrent(trip.tripId);
        state.activeTab = "overview";
        render();
        showToast("已建立「墾丁 10 人夏日出遊」並同步至 Firestore！", "success");
        return;
      }

      if (action === "open-ai-assistant") {
        showAiAssistantModal();
        return;
      }

      if (action === "quick-ai-q") {
        const input = document.getElementById("ai-chat-input");
        const form = document.getElementById("ai-chat-form");
        if (input && form) {
          input.value = btn.dataset.q;
          form.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
        }
        return;
      }

      if (action === "demo-login" || action === "switch-demo-user") {
        const uid = btn.dataset.uid;
        state.user = await getServices().DataService.signInDemo(uid);
        closeModal();
        await refreshTripsAndCurrent();
        showToast(`已登入為「${state.user.displayName}」`, "success");
        return;
      }

      if (action === "logout") {
        await getServices().DataService.signOut();
        state.user = null;
        state.currentTrip = null;
        state.draft = null;
        state.activeMemberId = null;
        closeModal();
        render();
        showToast("已登出帳號");
        return;
      }

      if (action === "open-account-menu") {
        showAccountMenuModal();
        return;
      }

      if (action === "open-create-trip") {
        showCreateTripModal();
        return;
      }

      if (action === "open-join-trip") {
        showJoinTripModal();
        return;
      }

      if (action === "confirm-delete-trip") {
        e.stopPropagation();
        showConfirmDeleteTripModal(btn.dataset.tripId);
        return;
      }

      if (action === "execute-delete-trip") {
        const tripId = btn.dataset.tripId;
        btn.disabled = true;
        btn.textContent = "刪除中...";
        await getServices().DataService.deleteTrip(tripId);
        if (state.currentTrip && state.currentTrip.tripId === tripId) {
          state.currentTrip = null;
          state.draft = null;
          state.activeMemberId = null;
        }
        closeModal();
        await refreshTripsAndCurrent();
        showToast("已永久刪除行程帳本", "success");
        return;
      }

      if (action === "open-saved-roles") {
        showSavedRolesModal();
        return;
      }

      if (action === "save-trip-roles") {
        if (state.currentTrip) {
          const merged = saveRolesList([
            ...loadSavedRoles(),
            ...state.currentTrip.members.map((m) => m.name)
          ]);
          showToast(`已將本行程角色存入常用角色庫（共 ${merged.length} 位）`, "success");
        }
        return;
      }

      if (action === "fill-saved-roles-create") {
        const ta = document.getElementById("new-trip-members");
        if (ta) {
          const roles = loadSavedRoles().filter((r) => r !== state.user?.displayName);
          ta.value = roles.join("、");
        }
        return;
      }

      if (action === "append-role-to-create" || action === "append-role-to-add") {
        const taId = action === "append-role-to-create" ? "new-trip-members" : "guest-member-names";
        const ta = document.getElementById(taId);
        const rName = btn.dataset.roleName;
        if (ta && rName) {
          const existing = ta.value.split(/[,，、\n]+/).map((s) => s.trim()).filter(Boolean);
          if (!existing.includes(rName)) {
            existing.push(rName);
            ta.value = existing.join("、");
          }
        }
        return;
      }

      if (action === "switch-active-role") {
        state.activeMemberId = btn.dataset.memberId;
        state.chatHistory = [];
        const m = getActiveMember(state.currentTrip);
        render();
        showToast(`已切換為「${m ? m.name : ""}」視角`, "success");
        return;
      }

      if (action === "open-rename-member") {
        showRenameMemberModal(btn.dataset.memberId, btn.dataset.memberName);
        return;
      }

      if (action === "remove-member") {
        const mid = btn.dataset.memberId;
        const mname = btn.dataset.memberName;
        if (!window.confirm(`確定要移除角色「${mname}」嗎？`)) return;
        state.currentTrip = await getServices().DataService.removeMember(state.currentTrip.tripId, mid);
        if (state.activeMemberId === mid) state.activeMemberId = null;
        render();
        showToast(`已移除角色「${mname}」`, "success");
        return;
      }

      if (action === "open-add-member") {
        syncDraftInputsFromDom();
        showAddMemberModal();
        return;
      }

      if (action === "reset-demo") {
        await getServices().DataService.resetDemoData();
        state.currentTrip = null;
        await refreshTripsAndCurrent();
        showToast("已還原預設示範行程資料", "success");
        return;
      }

      if (action === "open-trip") {
        const tripId = btn.dataset.tripId;
        state.currentTrip = await getServices().DataService.getTrip(tripId);
        state.activeTab = "overview";
        state.categoryFilter = "全部";
        state.draft = null;
        state.chatHistory = [];
        state.activeMemberId = null;
        render();
        return;
      }

      if (action === "go-hub") {
        state.currentTrip = null;
        state.draft = null;
        state.activeMemberId = null;
        await refreshTripsAndCurrent();
        return;
      }

      if (action === "switch-tab") {
        const tab = btn.dataset.tab;
        if (tab === "editor" && !state.draft && state.currentTrip) {
          state.draft = createFreshDraft(state.currentTrip);
        }
        state.activeTab = tab;
        render();
        return;
      }

      if (action === "start-new-expense") {
        state.draft = createFreshDraft(state.currentTrip);
        state.activeTab = "editor";
        render();
        return;
      }

      if (action === "cancel-editor") {
        state.draft = null;
        state.activeTab = "overview";
        render();
        return;
      }

      if (action === "filter-category") {
        state.categoryFilter = btn.dataset.category;
        render();
        return;
      }

      if (action === "open-expense-detail") {
        showExpenseDetailModal(btn.dataset.expenseId);
        return;
      }

      if (action === "edit-expense") {
        const exp = state.currentTrip.expenses.find((x) => x.expenseId === btn.dataset.expenseId);
        if (exp) {
          state.draft = createFreshDraft(state.currentTrip, exp);
          state.activeTab = "editor";
          closeModal();
          render();
        }
        return;
      }

      if (action === "delete-expense") {
        const expId = btn.dataset.expenseId;
        state.currentTrip = await getServices().DataService.deleteExpense(state.currentTrip.tripId, expId);
        state.draft = null;
        state.activeTab = "overview";
        closeModal();
        render();
        showToast("已刪除花費並重新計算結算", "success");
        return;
      }

      if (action === "toggle-sub-member") {
        syncDraftInputsFromDom();
        const idx = Number(btn.dataset.idx);
        const mid = btn.dataset.memberId;
        const list = state.draft.subItems[idx].participantIds;
        const pos = list.indexOf(mid);
        if (pos >= 0) list.splice(pos, 1);
        else list.push(mid);
        render();
        return;
      }

      if (action === "select-all-sub") {
        syncDraftInputsFromDom();
        const idx = Number(btn.dataset.idx);
        state.draft.subItems[idx].participantIds = state.currentTrip.members.map((m) => m.memberId);
        render();
        return;
      }

      if (action === "clear-all-sub") {
        syncDraftInputsFromDom();
        const idx = Number(btn.dataset.idx);
        state.draft.subItems[idx].participantIds = [];
        render();
        return;
      }

      if (action === "add-subitem") {
        syncDraftInputsFromDom();
        const allIds = state.currentTrip.members.map((m) => m.memberId);
        state.draft.subItems.push({
          itemName: `子項目 ${state.draft.subItems.length + 1}`,
          amount: "",
          participantIds: [...allIds]
        });
        render();
        return;
      }

      if (action === "remove-subitem") {
        syncDraftInputsFromDom();
        const idx = Number(btn.dataset.idx);
        if (state.draft.subItems.length > 1) {
          state.draft.subItems.splice(idx, 1);
          render();
        }
        return;
      }

      if (action === "sync-total-from-subs") {
        syncDraftInputsFromDom();
        const sum = Engine.roundMoney(
          state.draft.subItems.reduce((acc, s) => acc + (Number(s.amount) || 0), 0)
        );
        state.draft.totalAmount = sum;
        render();
        showToast(`已同步總金額為 ${Engine.formatCurrency(sum)}`, "success");
        return;
      }

      if (action === "open-ai-modal") {
        syncDraftInputsFromDom();
        showAiReceiptModal();
        return;
      }

      if (action === "fill-ai-sample") {
        const sample = getServices().AiService.SAMPLE_RECEIPTS[Number(btn.dataset.sampleIdx)];
        if (sample) {
          const ta = document.getElementById("ai-receipt-input");
          if (ta) ta.value = sample.text;
          ta.dataset.sampleTitle = sample.title;
          ta.dataset.sampleCategory = sample.category;
        }
        return;
      }

      if (action === "switch-settle-subtab") {
        state.settleSubTab = btn.dataset.subtab;
        render();
        return;
      }

      if (action === "toggle-paid") {
        const key = btn.dataset.key;
        state.currentTrip = await getServices().DataService.toggleSettlementPaid(state.currentTrip.tripId, key);
        render();
        showToast("已更新還款狀態", "success");
        return;
      }

      if (action === "copy-settlement") {
        const settlement = Engine.calculateTripSettlement(state.currentTrip.members, state.currentTrip.expenses);
        const text = Engine.buildSummaryText(state.currentTrip, settlement, state.currentTrip.settlementsPaid);
        await copyTextToClipboard(text);
        showToast("已複製結算通知文字，可直接貼上 LINE 群組！", "success");
        return;
      }

      if (action === "export-csv") {
        const settlement = Engine.calculateTripSettlement(state.currentTrip.members, state.currentTrip.expenses);
        const csv = Engine.buildSettlementCsv(state.currentTrip, settlement, state.currentTrip.settlementsPaid);
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${state.currentTrip.tripName}_結算報表.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        showToast("已匯出 CSV 結算報表", "success");
        return;
      }

      if (action === "copy-invite-code") {
        await copyTextToClipboard(btn.dataset.code);
        showToast(`已複製邀請碼 ${btn.dataset.code}`, "success");
        return;
      }
    } catch (err) {
      showToast(err.message || "操作失敗，請稍後再試", "error");
    }
  });

  // 監聽子項目模式開關與金額即時變動
  document.addEventListener("change", (e) => {
    if (e.target.id === "active-role-select" && state.currentTrip) {
      state.activeMemberId = e.target.value;
      state.chatHistory = [];
      const m = getActiveMember(state.currentTrip);
      render();
      showToast(`已切換為「${m ? m.name : ""}」視角`, "success");
      return;
    }
    if (e.target.id === "toggle-subitem" && state.draft) {
      syncDraftInputsFromDom();
      const checked = e.target.checked;
      state.draft.isSubItemSplit = checked;
      const allIds = state.currentTrip.members.map((m) => m.memberId);

      if (checked && state.draft.subItems.length < 2) {
        const total = Number(state.draft.totalAmount) || 0;
        const firstAmt = total > 0 ? Math.round(total * 0.6) : "";
        const secondAmt = total > 0 ? Engine.roundMoney(total - firstAmt) : "";
        state.draft.subItems = [
          { itemName: "食物零食", amount: firstAmt, participantIds: [...allIds] },
          { itemName: "酒類飲品", amount: secondAmt, participantIds: allIds.slice(0, Math.max(1, Math.min(6, allIds.length))) }
        ];
      } else if (!checked) {
        state.draft.subItems = [
          { itemName: state.draft.title || "全員平分", amount: state.draft.totalAmount, participantIds: [...allIds] }
        ];
      }
      render();
    }
  });

  // 即時更新防呆提示列（在輸入金額時不重整整頁以保留游標，改為在 blur/input 更新防呆文字）
  document.addEventListener("input", (e) => {
    if (state.activeTab !== "editor" || !state.draft) return;
    if (e.target.id === "exp-total" || e.target.dataset.field === "sub-amount") {
      syncDraftInputsFromDom();
      if (state.draft.isSubItemSplit) {
        const bar = document.querySelector(".validation-bar");
        if (bar) {
          const totalNum = Number(state.draft.totalAmount) || 0;
          const subSum = Engine.roundMoney(
            state.draft.subItems.reduce((acc, s) => acc + (Number(s.amount) || 0), 0)
          );
          const diff = Engine.roundMoney(totalNum - subSum);
          const allHavePeople = state.draft.subItems.every((s) => s.participantIds.length > 0);
          const ok = totalNum > 0 && Math.abs(diff) <= 0.01 && allHavePeople;
          bar.className = `validation-bar ${ok ? "ok" : "error"}`;
          const span = bar.querySelector("span");
          if (span) {
            if (ok) span.textContent = `✓ 子項目總計 ${Engine.formatCurrency(subSum)}（已全額分配，誤差 0 元）`;
            else if (!allHavePeople) span.textContent = "⚠ 有子項目尚未勾選任何分攤人員";
            else if (diff > 0) span.textContent = `⚠ 尚有 ${Engine.formatCurrency(diff)} 未分配（目前小計 ${Engine.formatCurrency(subSum)}）`;
            else span.textContent = `⚠ 子項目小計超出總金額 ${Engine.formatCurrency(Math.abs(diff))}`;
          }
        }
      }
    }
  });

  // 表單送出處理
  document.addEventListener("submit", async (e) => {
    e.preventDefault();
    const formId = e.target.id;

    try {
      if (formId === "custom-login-form") {
        const name = document.getElementById("login-name").value;
        const email = document.getElementById("login-email").value;
        state.user = await getServices().DataService.signInCustom(name, email);
        await refreshTripsAndCurrent();
        showToast(`歡迎加入，${state.user.displayName}！`, "success");
        return;
      }

      if (formId === "create-trip-form") {
        const tripName = document.getElementById("new-trip-name").value;
        const dateRange = document.getElementById("new-trip-date").value;
        const rawMembers = document.getElementById("new-trip-members").value;
        const saveToLibrary = document.getElementById("save-roles-checkbox")?.checked;
        const memberNames = rawMembers.split(/[,，、\n]+/).map((s) => s.trim()).filter(Boolean);
        const newTrip = await getServices().DataService.createTrip({
          tripName,
          dateRange,
          memberNames,
          creator: state.user
        });
        if (saveToLibrary && memberNames.length > 0) {
          saveRolesList([...loadSavedRoles(), ...memberNames]);
        }
        closeModal();
        state.activeMemberId = null;
        await refreshTripsAndCurrent(newTrip.tripId);
        state.activeTab = "overview";
        render();
        showToast(`已建立行程（共 ${newTrip.members.length} 位角色）！`, "success");
        return;
      }

      if (formId === "join-trip-form") {
        const code = document.getElementById("join-code-input").value;
        const trip = await getServices().DataService.joinTripByCode(code, state.user);
        closeModal();
        await refreshTripsAndCurrent(trip.tripId);
        state.activeTab = "overview";
        render();
        showToast(`已加入「${trip.tripName}」！`, "success");
        return;
      }

      if (formId === "add-member-form") {
        const raw = document.getElementById("guest-member-names").value;
        const names = raw.split(/[,，、\n]+/).map((s) => s.trim()).filter(Boolean);
        const result = await getServices().DataService.addMembersBatch(state.currentTrip.tripId, names);
        state.currentTrip = result.trip;
        // 若正在新增花費草稿中且是一般平分模式，順便把新角色自動納入分攤名單
        if (state.draft && !state.draft.isSubItemSplit && state.draft.subItems[0]) {
          result.added.forEach((m) => {
            if (!state.draft.subItems[0].participantIds.includes(m.memberId)) {
              state.draft.subItems[0].participantIds.push(m.memberId);
            }
          });
        }
        closeModal();
        render();
        showToast(`已成功新增 ${result.added.length} 位角色：${result.added.map((m) => m.name).join("、")}`, "success");
        return;
      }

      if (formId === "rename-member-form") {
        const mid = e.target.dataset.memberId;
        const newName = document.getElementById("rename-member-input").value;
        state.currentTrip = await getServices().DataService.renameMember(state.currentTrip.tripId, mid, newName);
        closeModal();
        render();
        showToast(`已更名為「${newName.trim()}」`, "success");
        return;
      }

      if (formId === "saved-roles-form") {
        const raw = document.getElementById("saved-roles-textarea").value;
        const names = raw.split(/[,，、\n]+/).map((s) => s.trim()).filter(Boolean);
        const saved = saveRolesList(names);
        closeModal();
        render();
        showToast(`已儲存常用角色庫（共 ${saved.length} 位）`, "success");
        return;
      }

      if (formId === "expense-editor-form") {
        syncDraftInputsFromDom();
        const payload = { ...state.draft };
        payload.totalAmount = Number(payload.totalAmount);

        if (!payload.isSubItemSplit) {
          payload.subItems = [
            {
              itemName: payload.title.trim() || "全員平分",
              amount: payload.totalAmount,
              participantIds: [...payload.subItems[0].participantIds]
            }
          ];
        } else {
          payload.subItems = payload.subItems.map((s, idx) => ({
            itemName: (s.itemName || "").trim() || `子項目 ${idx + 1}`,
            amount: Number(s.amount),
            participantIds: [...s.participantIds]
          }));
        }

        state.currentTrip = await getServices().DataService.saveExpense(state.currentTrip.tripId, payload);
        state.draft = null;
        state.activeTab = "overview";
        render();
        showToast("已儲存花費並自動更新所有結算！", "success");
        return;
      }

      if (formId === "ai-chat-form") {
        const input = document.getElementById("ai-chat-input");
        const sendBtn = document.getElementById("ai-chat-send");
        const q = input.value.trim();
        if (!q) return;
        state.chatHistory.push({ role: "user", text: q });
        input.value = "";
        showAiAssistantModal();
        const sendBtn2 = document.getElementById("ai-chat-send");
        if (sendBtn2) {
          sendBtn2.disabled = true;
          sendBtn2.textContent = "思考中...";
        }
        const settlement = Engine.calculateTripSettlement(state.currentTrip.members, state.currentTrip.expenses);
        const activeM = getActiveMember(state.currentTrip);
        const aiUser = activeM ? { uid: "__view_" + activeM.memberId, displayName: activeM.name } : state.user;
        const answer = await getServices().AiService.askTripAssistant(q, state.currentTrip, settlement, aiUser);
        state.chatHistory.push({ role: "bot", text: answer });
        showAiAssistantModal();
        return;
      }

      if (formId === "ai-parse-form") {
        const ta = document.getElementById("ai-receipt-input");
        const submitBtn = document.getElementById("ai-submit-btn");
        submitBtn.disabled = true;
        submitBtn.textContent = "AI 解析分類中...";

        const result = await getServices().AiService.parseReceiptText(ta.value, state.currentTrip.members);
        if (!state.draft.title && ta.dataset.sampleTitle) {
          state.draft.title = ta.dataset.sampleTitle;
        }
        if (ta.dataset.sampleCategory) {
          state.draft.category = ta.dataset.sampleCategory;
        }
        state.draft.totalAmount = result.totalAmount;
        state.draft.isSubItemSplit = result.isSubItemSplit;
        state.draft.subItems = result.subItems.map((s) => ({
          itemName: s.itemName,
          amount: s.amount,
          participantIds: [...s.participantIds]
        }));
        closeModal();
        render();
        showToast(result.summary, "success");
        return;
      }
    } catch (err) {
      const submitBtn = document.getElementById("ai-submit-btn");
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "開始 AI 智慧拆帳";
      }
      showToast(err.message || "發生錯誤，請檢查輸入欄位", "error");
    }
  });

  // 應用程式初始化（等待 Firebase ES Module 完成掛載，失敗時自動維持本機示範模式）
  async function init() {
    let waited = 0;
    while (!global.SplitTrip.initFirebaseBackend && waited < 1500) {
      await new Promise((r) => setTimeout(r, 50));
      waited += 50;
    }
    if (global.SplitTrip.initFirebaseBackend) {
      await global.SplitTrip.initFirebaseBackend();
    } else {
      global.SplitTrip.BackendMode = "demo";
    }

    state.user = await getServices().DataService.getCurrentUser();
    if (state.user) {
      state.trips = await getServices().DataService.listTripsForUser(state.user.uid);
    }
    render();
  }

  init();
})(window);
