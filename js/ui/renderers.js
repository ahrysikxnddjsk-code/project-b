/**
 * renderers.js — 旅帳通 SplitTrip 畫面渲染層
 * 職責：將應用程式狀態純粹渲染為 HTML，不含資料持久化操作。
 */
(function (global) {
  const CATEGORY_ICONS = {
    "採買": "🛒",
    "住宿": "🏠",
    "餐飲": "🍽️",
    "交通": "🚗",
    "娛樂": "🎟️",
    "其他": "🧾"
  };

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function avatarHtml(name, color, sizeClass = "") {
    const ch = (name || "?").trim().slice(0, 1);
    return `<span class="avatar ${sizeClass}" style="background:${esc(color || "#0d9488")}">${esc(ch)}</span>`;
  }

  function renderLoginView(demoAccounts, isCloud) {
    return `
      <div class="login-page">
        <div class="login-card">
          <div class="login-brand">
            <div class="login-logo">旅</div>
            <h1>旅帳通 SplitTrip</h1>
            <p>團體出遊智慧分帳與最佳化結算系統</p>
            <div class="demo-badge">
              ${isCloud
                ? "☁ Firebase 雲端同步 ＋ Gemini AI 已連線"
                : "W14 雙模式就緒 · 填入 Firebase 設定即啟用雲端同步"}
            </div>
          </div>

          ${isCloud ? `
            <button type="button" class="google-btn" data-action="google-login">
              <span style="font-size:18px;font-weight:800;color:#2563eb;">G</span>
              <span>使用 Google 帳號登入（Firebase Auth）</span>
            </button>
            <p style="font-size:12.5px;color:var(--text-muted);text-align:center;margin:14px 0 0;">
              未登入前不會讀取任何雲端資料。登入後可跨裝置同步 Cloud Firestore 行程與使用內建 Gemini AI。
            </p>
          ` : `
            <div class="quick-accounts-label">快速以示範成員身分登入（體驗不同視角）：</div>
            <div class="quick-account-grid">
              ${demoAccounts.map((acc) => `
                <button type="button" class="quick-account-btn" data-action="demo-login" data-uid="${esc(acc.uid)}">
                  ${avatarHtml(acc.displayName, acc.avatarColor)}
                  <div>
                    <span class="qa-name">${esc(acc.displayName)}</span>
                    <span class="qa-role">${esc(acc.roleHint)}</span>
                  </div>
                </button>
              `).join("")}
            </div>

            <div class="divider-line">或自訂帳號模擬 Google 登入</div>

            <form id="custom-login-form">
              <div class="form-group">
                <label class="form-label" for="login-name">顯示名稱</label>
                <input id="login-name" class="form-input" type="text" placeholder="例如：阿傑、王小明" required />
              </div>
              <div class="form-group">
                <label class="form-label" for="login-email">Email（選填）</label>
                <input id="login-email" class="form-input" type="email" placeholder="example@gmail.com" />
              </div>
              <button type="submit" class="btn btn-primary btn-block">登入並進入我的行程</button>
            </form>
          `}
        </div>
      </div>
    `;
  }

  function renderHeader({ user, trip, activeTab }) {
    const isTripView = !!trip;
    return `
      <header class="top-header">
        <div class="top-header-inner">
          <div class="brand-inline">
            ${isTripView
              ? `<button type="button" class="icon-btn" data-action="go-hub" title="返回行程大廳" aria-label="返回行程大廳">←</button>`
              : `<span class="brand-icon">旅</span>`
            }
            <div class="header-titles">
              <h1 class="header-title">${isTripView ? esc(trip.tripName) : "旅帳通 SplitTrip"}</h1>
              <p class="header-sub">${isTripView ? `${esc(trip.dateRange)} · ${trip.members.length} 人同行` : "我的團體出遊帳本大廳"}</p>
            </div>
          </div>

          ${isTripView ? `
            <nav class="desktop-tabs" aria-label="主導覽">
              <button type="button" class="desktop-tab-btn ${activeTab === "overview" ? "active" : ""}" data-action="switch-tab" data-tab="overview">總覽</button>
              <button type="button" class="desktop-tab-btn ${activeTab === "editor" ? "active" : ""}" data-action="switch-tab" data-tab="editor">記帳</button>
              <button type="button" class="desktop-tab-btn ${activeTab === "settlement" ? "active" : ""}" data-action="switch-tab" data-tab="settlement">結算</button>
              <button type="button" class="desktop-tab-btn ${activeTab === "members" ? "active" : ""}" data-action="switch-tab" data-tab="members">角色</button>
            </nav>
          ` : ""}

          <div class="header-actions">
            <span class="mode-pill ${global.SplitTrip.BackendMode === 'firebase' ? 'cloud' : 'demo'}">${global.SplitTrip.BackendMode === 'firebase' ? '☁ Firestore' : '💾 本機示範'}</span>
            <button type="button" class="user-pill" data-action="open-account-menu" title="切換帳號或登出">
              ${avatarHtml(user.displayName, user.avatarColor, "avatar-sm")}
              <span>${esc(user.displayName)}</span>
            </button>
          </div>
        </div>
      </header>
    `;
  }

  function renderHubView(user, trips, savedRoles = []) {
    const Engine = global.SplitTrip.Engine;
    const isCloud = global.SplitTrip.BackendMode === "firebase";
    return `
      ${renderHeader({ user, trip: null })}
      <main class="main-content">
        <div class="hub-actions">
          <button type="button" class="btn btn-primary" data-action="open-create-trip">＋ 建立新行程</button>
          <button type="button" class="btn btn-outline" data-action="open-join-trip">🔑 輸入邀請碼加入</button>
        </div>

        <div class="role-switcher-bar" style="margin-bottom:18px;">
          <div class="role-switcher-left">
            <span class="role-switcher-label">👤 單帳號多角色管理：不用所有人都下載程式，您可以直接在同一個帳號建立多位出遊角色（常用角色庫：${savedRoles.length} 位）</span>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" data-action="open-saved-roles">⚙️ 管理常用角色庫</button>
        </div>

        <div class="section-bar">
          <h2>我的行程帳本（${trips.length}）</h2>
          ${isCloud ? `<button type="button" class="btn btn-secondary btn-sm" data-action="create-cloud-sample">＋ 建立墾丁10人示範行程</button>` : `<button type="button" class="btn btn-secondary btn-sm" data-action="reset-demo">↺ 重置示範資料</button>`}
        </div>

        ${trips.length === 0 ? `
          <div class="empty-state">
            <div class="empty-ico">🧳</div>
            <p>目前尚未加入任何出遊行程，立即建立新行程並一次新增所有同行角色吧！</p>
          </div>
        ` : `
          <div class="trip-grid">
            ${trips.map((t) => {
              const settlement = Engine.calculateTripSettlement(t.members, t.expenses);
              const myMember = t.members.find((m) => m.uid === user.uid || m.name === user.displayName) || t.members[0];
              const myBal = myMember ? settlement.memberBalances.find((b) => b.memberId === myMember.memberId) : null;
              const canDelete = !isCloud || !t.createdBy || t.createdBy === user.uid;
              let badgeHtml = `<span class="balance-badge settled">尚未分攤</span>`;
              if (myBal) {
                if (myBal.net > 0.01) badgeHtml = `<span class="balance-badge positive">${esc(myMember.name)}應收 +${Engine.formatCurrency(myBal.net)}</span>`;
                else if (myBal.net < -0.01) badgeHtml = `<span class="balance-badge negative">${esc(myMember.name)}應付 ${Engine.formatCurrency(Math.abs(myBal.net))}</span>`;
                else badgeHtml = `<span class="balance-badge settled">已結清 NT$ 0</span>`;
              }
              return `
                <article class="trip-card" data-action="open-trip" data-trip-id="${esc(t.tripId)}">
                  <div class="trip-card-head">
                    <div>
                      <h3>${esc(t.tripName)}</h3>
                      <div class="header-sub">${esc(t.dateRange)} · ${t.members.length} 位角色 · ${t.expenses.length} 筆花費</div>
                    </div>
                    <div class="trip-card-head-right">
                      <span class="code-chip">${esc(t.inviteCode)}</span>
                      ${canDelete ? `<button type="button" class="trip-delete-btn" data-action="confirm-delete-trip" data-trip-id="${esc(t.tripId)}" title="刪除此行程">🗑 刪除</button>` : ""}
                    </div>
                  </div>
                  <div class="trip-card-stats">
                    <span>總花費 <strong>${Engine.formatCurrency(settlement.totalTripAmount)}</strong></span>
                    ${badgeHtml}
                  </div>
                </article>
              `;
            }).join("")}
          </div>
        `}
      </main>
    `;
  }

  function renderRoleSwitcherBar(trip, activeMember) {
    return `
      <div class="role-switcher-bar">
        <div class="role-switcher-left">
          <span class="role-switcher-label">🎭 目前檢視角色：</span>
          <select id="active-role-select" class="role-select" aria-label="切換檢視角色">
            ${trip.members.map((m) => `
              <option value="${esc(m.memberId)}" ${activeMember && m.memberId === activeMember.memberId ? "selected" : ""}>${esc(m.name)}${m.uid ? "（已綁定）" : "（代管角色）"}</option>
            `).join("")}
          </select>
        </div>
        <button type="button" class="btn btn-outline btn-sm" data-action="open-add-member">＋ 新增角色</button>
      </div>
    `;
  }

  function renderOverviewTab({ user, trip, settlement, categoryFilter, activeMember }) {
    const Engine = global.SplitTrip.Engine;
    const myMember = activeMember || trip.members.find((m) => m.uid === user.uid || m.name === user.displayName) || trip.members[0];
    const roleLabel = myMember ? myMember.name : "我";
    const myBal = myMember
      ? settlement.memberBalances.find((b) => b.memberId === myMember.memberId)
      : { paid: 0, owed: 0, net: 0 };

    let netClass = "settled";
    let netText = `${esc(roleLabel)} 帳目已平衡 NT$ 0`;
    if (myBal.net > 0.01) {
      netClass = "positive";
      netText = `${esc(roleLabel)} 應收 +${Engine.formatCurrency(myBal.net)}`;
    } else if (myBal.net < -0.01) {
      netClass = "negative";
      netText = `${esc(roleLabel)} 應付 ${Engine.formatCurrency(Math.abs(myBal.net))}`;
    }

    const categories = ["全部", "採買", "住宿", "餐飲", "交通", "娛樂", "其他"];
    const filteredExpenses = categoryFilter === "全部"
      ? trip.expenses
      : trip.expenses.filter((e) => e.category === categoryFilter);

    const nameOf = (id) => {
      const m = trip.members.find((x) => x.memberId === id);
      return m ? m.name : "未知";
    };

    return `
      ${renderRoleSwitcherBar(trip, myMember)}
      <div class="dashboard-grid">
        <div>
          <section class="summary-hero">
            <div class="summary-hero-top">
              <div>
                <div class="summary-label">團隊總花費</div>
                <div class="summary-total">${Engine.formatCurrency(settlement.totalTripAmount)}</div>
                <div class="balance-badge ${netClass}">${netText}</div>
              </div>
              <button type="button" class="btn btn-primary btn-sm" data-action="switch-tab" data-tab="settlement">查看結算 →</button>
            </div>
            <div class="summary-meta-row">
              <span>${esc(roleLabel)} 墊付 <strong>${Engine.formatCurrency(myBal.paid)}</strong></span>
              <span>${esc(roleLabel)} 應攤 <strong>${Engine.formatCurrency(myBal.owed)}</strong></span>
              <span>${trip.members.length} 位角色 · ${trip.expenses.length} 筆花費</span>
            </div>
          </section>
        </div>

        <div>
          <div class="section-bar" style="margin-top:0;">
            <h2>花費明細（${filteredExpenses.length} 筆）</h2>
            <button type="button" class="btn btn-outline btn-sm" data-action="start-new-expense">＋ 記一筆</button>
          </div>

          <div class="filter-pills">
            ${categories.map((cat) => `
              <button type="button" class="filter-pill ${categoryFilter === cat ? "active" : ""}" data-action="filter-category" data-category="${esc(cat)}">${esc(cat)}</button>
            `).join("")}
          </div>

          ${filteredExpenses.length === 0 ? `
            <div class="empty-state">
              <div class="empty-ico">🧾</div>
              <p>此分類尚無花費紀錄，點擊「＋ 記一筆」開始記錄！</p>
            </div>
          ` : `
            <div class="expense-list">
              ${filteredExpenses.map((exp) => {
                const shares = Engine.calculateExpenseShares(exp);
                const myShare = myMember ? (shares[myMember.memberId] || 0) : 0;
                const splitLabel = exp.isSubItemSplit
                  ? `子項目拆帳 (${exp.subItems.map((s) => `${s.participantIds.length}人`).join("/")})`
                  : `${(exp.subItems[0]?.participantIds || []).length}人平分`;
                return `
                  <div class="expense-card" data-action="open-expense-detail" data-expense-id="${esc(exp.expenseId)}">
                    <div class="expense-left">
                      <span class="cat-badge">${CATEGORY_ICONS[exp.category] || "🧾"}</span>
                      <div class="expense-info">
                        <div class="expense-title">${esc(exp.title)}</div>
                        <div class="expense-tags">
                          <span class="split-tag ${exp.isSubItemSplit ? "subitem" : ""}">${esc(splitLabel)}</span>
                          <span>墊付人：${esc(nameOf(exp.payerId))} · ${esc(exp.date || "")}</span>
                        </div>
                      </div>
                    </div>
                    <div class="expense-right">
                      <div class="expense-amount">${Engine.formatCurrency(exp.totalAmount)}</div>
                      <div class="expense-my-share text-muted">
                        ${myShare > 0 ? `${esc(roleLabel)}分攤 ${Engine.formatCurrency(myShare)}` : `${esc(roleLabel)}未參與`}
                      </div>
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
          `}
        </div>
      </div>
    `;
  }

  function renderEditorTab({ trip, draft }) {
    const Engine = global.SplitTrip.Engine;
    const isEdit = !!draft.expenseId;
    const totalNum = Number(draft.totalAmount) || 0;
    const subSum = Engine.roundMoney(
      draft.subItems.reduce((acc, s) => acc + (Number(s.amount) || 0), 0)
    );
    const diff = Engine.roundMoney(totalNum - subSum);
    const allHavePeople = draft.subItems.every((s) => s.participantIds && s.participantIds.length > 0);
    const isBalanced = totalNum > 0 && Math.abs(diff) <= 0.01 && allHavePeople;

    return `
      <div class="card editor-card">
        <div class="section-bar" style="margin-top:0;">
          <h2>${isEdit ? "編輯花費與拆帳" : "新增花費與彈性拆帳"}</h2>
          <button type="button" class="btn btn-secondary btn-sm" data-action="cancel-editor">取消</button>
        </div>

        <button type="button" class="ai-trigger-btn" data-action="open-ai-modal">
          ${global.SplitTrip.AiService && global.SplitTrip.AiService.isCloudAi ? "✨ Gemini AI 收據明細自動拆帳" : "✨ AI 收據明細自動拆帳（本地降級模式）"}
        </button>

        <form id="expense-editor-form">
          <div class="form-group">
            <label class="form-label" for="exp-title">消費標題 *</label>
            <input id="exp-title" class="form-input" type="text" value="${esc(draft.title)}" placeholder="例如：家樂福採買、包棟民宿" required />
          </div>

          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="exp-total">總金額 (TWD) *</label>
              <input id="exp-total" class="form-input" type="number" min="1" step="any" value="${draft.totalAmount !== "" ? esc(draft.totalAmount) : ""}" placeholder="例如：4800" required />
            </div>
            <div class="form-group">
              <div class="inline-label-row"><label class="form-label" for="exp-payer">墊付人（角色）*</label><button type="button" class="link-btn" data-action="open-add-member">＋ 新增角色</button></div>
              <select id="exp-payer" class="form-select">
                ${trip.members.map((m) => `
                  <option value="${esc(m.memberId)}" ${draft.payerId === m.memberId ? "selected" : ""}>${esc(m.name)}</option>
                `).join("")}
              </select>
            </div>
          </div>

          <div class="form-row-2">
            <div class="form-group">
              <label class="form-label" for="exp-category">消費分類</label>
              <select id="exp-category" class="form-select">
                ${Object.keys(CATEGORY_ICONS).map((cat) => `
                  <option value="${esc(cat)}" ${draft.category === cat ? "selected" : ""}>${CATEGORY_ICONS[cat]} ${esc(cat)}</option>
                `).join("")}
              </select>
            </div>
            <div class="form-group">
              <label class="form-label" for="exp-date">消費日期</label>
              <input id="exp-date" class="form-input" type="date" value="${esc(draft.date)}" />
            </div>
          </div>

          <div class="switch-row">
            <div>
              <div class="switch-title">子項目彈性拆帳</div>
              <div class="switch-desc">同一筆發票可拆成多組（例：食物 10 人平分 ＋ 酒類 6 人分攤）</div>
            </div>
            <label class="toggle">
              <input type="checkbox" id="toggle-subitem" ${draft.isSubItemSplit ? "checked" : ""} />
              <span class="toggle-slider"></span>
            </label>
          </div>

          ${!draft.isSubItemSplit ? `
            <div class="subitem-card">
              <div class="subitem-head">
                <span class="subitem-badge">
                  一般平分 · ${draft.subItems[0].participantIds.length} 人分攤
                  ${draft.subItems[0].participantIds.length > 0 && totalNum > 0
                    ? `（每人 ${Engine.formatCurrency(totalNum / draft.subItems[0].participantIds.length)}）`
                    : ""}
                </span>
                <div>
                  <button type="button" class="btn btn-secondary btn-sm" data-action="select-all-sub" data-idx="0">全選</button>
                  <button type="button" class="btn btn-secondary btn-sm" data-action="clear-all-sub" data-idx="0">清除</button>
                </div>
              </div>
              <div class="member-picker-grid">
                ${trip.members.map((m) => {
                  const selected = draft.subItems[0].participantIds.includes(m.memberId);
                  return `
                    <button type="button" class="member-chip ${selected ? "selected" : ""}" data-action="toggle-sub-member" data-idx="0" data-member-id="${esc(m.memberId)}">
                      ${avatarHtml(m.name, m.avatarColor, "avatar-sm")}
                      <span>${esc(m.name)}</span>
                      ${selected ? `<span class="check-dot">✓</span>` : ""}
                    </button>
                  `;
                }).join("")}
              </div>
            </div>
          ` : `
            <div id="subitems-container">
              ${draft.subItems.map((sub, idx) => {
                const count = sub.participantIds.length;
                const amt = Number(sub.amount) || 0;
                const perPerson = count > 0 && amt > 0 ? Engine.formatCurrency(amt / count) : "尚未分配";
                return `
                  <div class="subitem-card">
                    <div class="subitem-head">
                      <span class="subitem-badge">子項目 ${idx + 1} · ${count} 人分攤 · ${perPerson}/人</span>
                      <div style="display:flex;gap:6px;">
                        <button type="button" class="btn btn-secondary btn-sm" data-action="select-all-sub" data-idx="${idx}">全選</button>
                        ${draft.subItems.length > 1 ? `<button type="button" class="btn btn-danger-ghost btn-sm" data-action="remove-subitem" data-idx="${idx}">刪除</button>` : ""}
                      </div>
                    </div>
                    <div class="form-row-2" style="margin-bottom:8px;">
                      <input type="text" class="form-input" data-field="sub-name" data-idx="${idx}" value="${esc(sub.itemName)}" placeholder="品項名稱（如：食物零食、酒類飲品）" />
                      <input type="number" min="0" step="any" class="form-input" data-field="sub-amount" data-idx="${idx}" value="${sub.amount !== "" ? esc(sub.amount) : ""}" placeholder="子項目金額" />
                    </div>
                    <div class="member-picker-grid">
                      ${trip.members.map((m) => {
                        const selected = sub.participantIds.includes(m.memberId);
                        return `
                          <button type="button" class="member-chip ${selected ? "selected" : ""}" data-action="toggle-sub-member" data-idx="${idx}" data-member-id="${esc(m.memberId)}">
                            ${avatarHtml(m.name, m.avatarColor, "avatar-sm")}
                            <span>${esc(m.name)}</span>
                            ${selected ? `<span class="check-dot">✓</span>` : ""}
                          </button>
                        `;
                      }).join("")}
                    </div>
                  </div>
                `;
              }).join("")}
              <button type="button" class="btn btn-outline btn-block btn-sm" data-action="add-subitem" style="margin-bottom:10px;">＋ 新增子項目（不同分攤成員）</button>
            </div>

            <div class="validation-bar ${isBalanced ? "ok" : "error"}">
              <span>
                ${isBalanced
                  ? `✓ 子項目總計 ${Engine.formatCurrency(subSum)}（已全額分配，誤差 0 元）`
                  : (!allHavePeople
                      ? "⚠ 有子項目尚未勾選任何分攤人員"
                      : (diff > 0
                          ? `⚠ 尚有 ${Engine.formatCurrency(diff)} 未分配（目前小計 ${Engine.formatCurrency(subSum)}）`
                          : `⚠ 子項目小計超出總金額 ${Engine.formatCurrency(Math.abs(diff))}`))
                }
              </span>
              ${Math.abs(diff) > 0.01 && subSum > 0 ? `
                <button type="button" class="btn btn-secondary btn-sm" data-action="sync-total-from-subs">以小計 ${Engine.formatCurrency(subSum)} 更新總金額</button>
              ` : ""}
            </div>
          `}

          <div style="display:flex;gap:10px;margin-top:16px;">
            ${isEdit ? `<button type="button" class="btn btn-danger-ghost" data-action="delete-expense" data-expense-id="${esc(draft.expenseId)}">刪除花費</button>` : ""}
            <button type="submit" class="btn btn-primary" style="flex:1;">${isEdit ? "儲存修改" : "儲存花費"}</button>
          </div>
        </form>
      </div>
    `;
  }

  function renderSettlementTab({ user, trip, settlement, subTab, activeMember }) {
    const Engine = global.SplitTrip.Engine;
    const paidMap = trip.settlementsPaid || {};
    const myMember = activeMember || trip.members.find((m) => m.uid === user.uid || m.name === user.displayName) || trip.members[0];
    const roleLabel = myMember ? myMember.name : "我";
    const memberById = (id) => trip.members.find((m) => m.memberId === id) || { name: "未知", avatarColor: "#64748b" };

    const completedCount = settlement.transfers.filter((t) => paidMap[t.key]).length;

    return `
      ${renderRoleSwitcherBar(trip, myMember)}
      <section class="summary-hero">
        <div class="summary-hero-top">
          <div>
            <div class="summary-label">智慧結算方案（最小化轉帳路徑演算法）</div>
            <div class="summary-total" style="font-size:24px;">
              共 ${settlement.transfers.length} 筆轉帳即可結清
            </div>
            <div class="balance-badge positive">
              已為 ${trip.members.length} 位角色簡化 ${settlement.savedTransferCount} 筆冗餘轉帳 · 已完成 ${completedCount}/${settlement.transfers.length} 筆
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" data-action="copy-settlement">📋 複製結算通知</button>
            <button type="button" class="btn btn-outline btn-sm" data-action="export-csv">⬇ 匯出 CSV 報表</button>
          </div>
        </div>
      </section>

      <div class="segment-control">
        <button type="button" class="segment-btn ${subTab === "transfers" ? "active" : ""}" data-action="switch-settle-subtab" data-subtab="transfers">最佳化轉帳建議（${settlement.transfers.length}）</button>
        <button type="button" class="segment-btn ${subTab === "balances" ? "active" : ""}" data-action="switch-settle-subtab" data-subtab="balances">各角色收支明細表（${trip.members.length}人）</button>
      </div>

      ${subTab === "transfers" ? `
        ${settlement.transfers.length === 0 ? `
          <div class="empty-state">
            <div class="empty-ico">🎉</div>
            <p>太棒了！目前所有角色帳目完全平衡，無須任何轉帳。</p>
          </div>
        ` : settlement.transfers.map((t) => {
          const fromM = memberById(t.fromMemberId);
          const toM = memberById(t.toMemberId);
          const isPaid = !!paidMap[t.key];
          const isMeFrom = myMember && myMember.memberId === t.fromMemberId;
          const isMeTo = myMember && myMember.memberId === t.toMemberId;
          const roleNote = isMeFrom ? `${esc(roleLabel)}需轉出` : (isMeTo ? `${esc(roleLabel)}將收到` : "");
          return `
            <div class="transfer-card ${isMeFrom || isMeTo ? "highlight-me" : ""} ${isPaid ? "paid" : ""}">
              <div class="transfer-flow">
                <div class="transfer-person">
                  ${avatarHtml(fromM.name, fromM.avatarColor)}
                  <span>${esc(fromM.name)}${isMeFrom ? "★" : ""}</span>
                </div>
                <div class="transfer-arrow">➔</div>
                <div class="transfer-person">
                  ${avatarHtml(toM.name, toM.avatarColor)}
                  <span>${esc(toM.name)}${isMeTo ? "★" : ""}</span>
                </div>
                ${roleNote ? `<span class="split-tag subitem">${roleNote}</span>` : ""}
              </div>
              <div class="transfer-right">
                <div class="transfer-amt">${Engine.formatCurrency(t.amount)}</div>
                <button type="button" class="paid-toggle-btn ${isPaid ? "is-paid" : ""}" data-action="toggle-paid" data-key="${esc(t.key)}">
                  ${isPaid ? "✓ 已還款" : "標記已還款"}
                </button>
              </div>
            </div>
          `;
        }).join("")}
      ` : `
        <div class="table-wrap">
          <table class="balance-table">
            <thead>
              <tr>
                <th>角色</th>
                <th>總墊付</th>
                <th>總應攤</th>
                <th>淨餘額（+應收 / -應付）</th>
              </tr>
            </thead>
            <tbody>
              ${settlement.memberBalances.map((b) => {
                const isMe = myMember && myMember.memberId === b.memberId;
                const cls = b.net > 0.01 ? "text-pos" : (b.net < -0.01 ? "text-neg" : "text-muted");
                const sign = b.net > 0.01 ? "+" : "";
                return `
                  <tr class="${isMe ? "me-row" : ""}">
                    <td>
                      <div style="display:inline-flex;align-items:center;gap:8px;">
                        ${avatarHtml(b.name, b.avatarColor, "avatar-sm")}
                        <span>${esc(b.name)}${isMe ? " ★" : ""}</span>
                      </div>
                    </td>
                    <td>${Engine.formatCurrency(b.paid)}</td>
                    <td>${Engine.formatCurrency(b.owed)}</td>
                    <td class="${cls}">${sign}${Engine.formatCurrency(b.net)}</td>
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>
        </div>
        <p style="font-size:12.5px;color:var(--text-muted);margin-top:10px;text-align:right;">
          系統帳目平衡檢核：全員淨餘額總和 ＝ <strong>${Engine.formatCurrency(settlement.netSum)}</strong>（誤差 0 元）
        </p>
      `}
    `;
  }

  function renderMembersTab({ user, trip, activeMember }) {
    const isCloud = global.SplitTrip.BackendMode === "firebase";
    const canDelete = !isCloud || !trip.createdBy || trip.createdBy === user.uid;

    return `
      <div class="section-bar" style="margin-top:0;">
        <div>
          <h2 style="margin:0;">行程角色與成員管理（${trip.members.length} 位）</h2>
          <div style="font-size:12.5px;color:var(--text-muted);margin-top:2px;">
            一個帳號就能幫整團建立多個角色，同行朋友完全不用下載或登入程式；也可隨時切換任何角色檢視個人收支。
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary btn-sm" data-action="open-add-member">＋ 新增多個角色</button>
          <button type="button" class="btn btn-secondary btn-sm" data-action="save-trip-roles">💾 存為常用角色庫</button>
        </div>
      </div>

      <div class="member-list">
        ${trip.members.map((m) => {
          const isViewing = activeMember && m.memberId === activeMember.memberId;
          const isMeAccount = m.uid && m.uid === user.uid;
          return `
            <div class="member-row-card ${isViewing ? "active-role-card" : ""}">
              <div style="display:flex;align-items:center;gap:10px;">
                ${avatarHtml(m.name, m.avatarColor)}
                <div>
                  <div style="font-weight:700;font-size:15px;">
                    ${esc(m.name)}
                    ${isViewing ? `<span class="split-tag subitem" style="margin-left:4px;">目前檢視中</span>` : ""}
                  </div>
                  <div style="font-size:12px;color:var(--text-muted);">
                    ${isMeAccount ? "已綁定您的登入帳號" : (m.uid ? "已綁定其他朋友帳號" : "本帳號代管角色（對方免登入即可分帳）")}
                  </div>
                </div>
              </div>
              <div class="member-actions">
                <button type="button" class="mini-btn ${isViewing ? "active-view" : ""}" data-action="switch-active-role" data-member-id="${esc(m.memberId)}">
                  ${isViewing ? "✓ 檢視中" : "👁 切換視角"}
                </button>
                <button type="button" class="mini-btn" data-action="open-rename-member" data-member-id="${esc(m.memberId)}" data-member-name="${esc(m.name)}">✏️ 改名</button>
                ${trip.members.length > 1 ? `<button type="button" class="mini-btn danger" data-action="remove-member" data-member-id="${esc(m.memberId)}" data-member-name="${esc(m.name)}">🗑 移除</button>` : ""}
              </div>
            </div>
          `;
        }).join("")}
      </div>

      <div class="invite-box" style="margin-top:20px;">
        <div>
          <div style="font-size:13px;opacity:0.9;">選用功能｜若朋友也想一起登入共編，可分享 6 碼邀請碼：</div>
          <div class="invite-code-big">${esc(trip.inviteCode)}</div>
        </div>
        <button type="button" class="btn btn-secondary" data-action="copy-invite-code" data-code="${esc(trip.inviteCode)}">📋 複製邀請碼</button>
      </div>

      ${canDelete ? `
        <div class="danger-zone">
          <div>
            <h3>刪除行程帳本</h3>
            <p>刪除「${esc(trip.tripName)}」後，該行程內的所有花費明細（${trip.expenses.length} 筆）與結算紀錄將永久移除且無法復原。</p>
          </div>
          <button type="button" class="btn btn-danger btn-sm" data-action="confirm-delete-trip" data-trip-id="${esc(trip.tripId)}">🗑 刪除此行程</button>
        </div>
      ` : ""}
    `;
  }

  function renderTripShell({ user, trip, activeTab, settlement, categoryFilter, draft, settleSubTab, activeMember }) {
    let bodyHtml = "";
    if (activeTab === "overview") {
      bodyHtml = renderOverviewTab({ user, trip, settlement, categoryFilter, activeMember });
    } else if (activeTab === "editor") {
      bodyHtml = renderEditorTab({ trip, draft });
    } else if (activeTab === "settlement") {
      bodyHtml = renderSettlementTab({ user, trip, settlement, subTab: settleSubTab, activeMember });
    } else if (activeTab === "members") {
      bodyHtml = renderMembersTab({ user, trip, activeMember });
    }

    return `
      ${renderHeader({ user, trip, activeTab })}
      <main class="main-content">
        ${bodyHtml}
      </main>
      ${activeTab !== "editor" ? `<button type="button" class="fab-ai" data-action="open-ai-assistant" title="詢問 AI 分帳小幫手">✨ AI 分帳小幫手</button><button type="button" class="fab" data-action="start-new-expense" title="新增花費" aria-label="新增花費">＋</button>` : ""}
      <nav class="bottom-nav" aria-label="行動版底部導覽">
        <button type="button" class="bottom-nav-btn ${activeTab === "overview" ? "active" : ""}" data-action="switch-tab" data-tab="overview">
          <span class="nav-ico">🏠</span><span>總覽</span>
        </button>
        <button type="button" class="bottom-nav-btn ${activeTab === "editor" ? "active" : ""}" data-action="switch-tab" data-tab="editor">
          <span class="nav-ico">✏️</span><span>記帳</span>
        </button>
        <button type="button" class="bottom-nav-btn ${activeTab === "settlement" ? "active" : ""}" data-action="switch-tab" data-tab="settlement">
          <span class="nav-ico">💳</span><span>結算</span>
        </button>
        <button type="button" class="bottom-nav-btn ${activeTab === "members" ? "active" : ""}" data-action="switch-tab" data-tab="members">
          <span class="nav-ico">👥</span><span>角色</span>
        </button>
      </nav>
    `;
  }

  global.SplitTrip = global.SplitTrip || {};
  global.SplitTrip.Renderers = {
    esc,
    avatarHtml,
    CATEGORY_ICONS,
    renderLoginView,
    renderHubView,
    renderTripShell
  };
})(window);
