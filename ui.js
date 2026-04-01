/**
 * ui.js — All DOM Manipulation & Rendering
 *
 * Responsible for:
 *   - Rendering people, expenses, balances, settlements
 *   - Showing/hiding modals
 *   - Toast notifications
 *   - Split input area rendering
 *   - Avatar generation
 */

const UI = (() => {
  // ── Avatar Colors ──────────────────────────────────────────
  const AVATAR_COLORS = [
    '#C8FF00', '#FF6B6B', '#4ECDC4', '#FFE66D',
    '#A8E6CF', '#FF8B94', '#B5B9FF', '#FF9F43',
    '#48DBD7', '#FF6348',
  ];

  let _colorIndex = 0;

  function nextColor() {
    const c = AVATAR_COLORS[_colorIndex % AVATAR_COLORS.length];
    _colorIndex++;
    return c;
  }

  function initColorIndex(count) {
    _colorIndex = count;
  }

  function avatarInitial(name) {
    return name ? name.charAt(0).toUpperCase() : '?';
  }

  function avatarHTML(person, sizeClass = '') {
    return `<div class="avatar ${sizeClass}" style="background:${person.color}">${avatarInitial(person.name)}</div>`;
  }

  // ── Escape HTML ────────────────────────────────────────────
  function esc(str) {
    return String(str).replace(/[&<>"']/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  }

  // ── Format currency ────────────────────────────────────────
  const CURRENCY_SYMBOLS = {
    INR: '₹', USD: '$', EUR: '€', GBP: '£', AED: 'AED ',
    JPY: '¥', AUD: 'A$', CAD: 'C$', SGD: 'S$', CHF: 'CHF '
  };

  function _getBaseCurrency() {
    return (Storage.getSettings()?.baseCurrency || 'INR').toUpperCase();
  }

  function currencySymbol(code) {
    return CURRENCY_SYMBOLS[String(code || '').toUpperCase()] || `${String(code || '').toUpperCase()} `;
  }

  function fmt(n, code = _getBaseCurrency()) {
    const value = Number(n) || 0;
    const c = String(code || 'INR').toUpperCase();
    try {
      return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: c,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(value);
    } catch (_) {
      return currencySymbol(c) + value.toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
    }
  }

  // ── Format date ────────────────────────────────────────────
  function fmtDate(dateStr) {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  // ══════════════════════════════════════════════════════════
  //  TOAST NOTIFICATIONS
  // ══════════════════════════════════════════════════════════
  const toastIcons = { success: '✓', error: '✕', info: 'ℹ' };

  function showToast(message, type = 'success', duration = 3000) {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `<span class="toast-icon">${toastIcons[type] || 'ℹ'}</span><span>${esc(message)}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(20px)';
      toast.style.transition = 'all 0.3s ease';
      setTimeout(() => toast.remove(), 300);
    }, duration);
  }

  // ══════════════════════════════════════════════════════════
  //  MODAL MANAGEMENT
  // ══════════════════════════════════════════════════════════
  function showModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('hidden');
  }

  function hideModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add('hidden');
  }

  function hideAllModals() {
    document.querySelectorAll('.modal-overlay').forEach(m => m.classList.add('hidden'));
  }

  // ══════════════════════════════════════════════════════════
  //  SIDEBAR PEOPLE LIST
  // ══════════════════════════════════════════════════════════
  function renderSidebarPeople(people, onRemove) {
    const el = document.getElementById('sidebarPeopleList');
    if (!el) return;

    if (people.length === 0) {
      el.innerHTML = '<div style="color:var(--text3);font-size:12px;padding:6px 0">No members yet.</div>';
      return;
    }

    el.innerHTML = people.map(p => `
      <div class="sidebar-person" title="${esc(p.name)}">
        ${avatarHTML(p, 'avatar-sm')}
        <span class="person-name">${esc(p.name)}</span>
        <button class="remove-person-btn" data-id="${p.id}" title="Remove ${esc(p.name)}">✕</button>
      </div>
    `).join('');

    el.querySelectorAll('.remove-person-btn').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        onRemove(btn.dataset.id);
      });
    });
  }

  // ══════════════════════════════════════════════════════════
  //  STATS DASHBOARD
  // ══════════════════════════════════════════════════════════
  function renderStats(people, expenses, balances) {
    const total = expenses.reduce((s, e) => s + e.amount, 0);

    // You owe / owed to you — sum all negatives/positives
    let youOwe = 0, owedToYou = 0;
    Object.values(balances).forEach(b => {
      if (b < 0) youOwe += -b;
      else if (b > 0) owedToYou += b;
    });

    setEl('statTotalSpent', fmt(total));
    setEl('statExpCount',   `${expenses.length} expense${expenses.length !== 1 ? 's' : ''}`);
    setEl('statYouOwe',     fmt(youOwe));
    setEl('statOwedToYou',  fmt(owedToYou));
    setEl('statMembers',    people.length);
  }

  // ══════════════════════════════════════════════════════════
  //  BALANCES LIST
  // ══════════════════════════════════════════════════════════
  function renderBalancesList(people, balances) {
    const el = document.getElementById('balancesList');
    const badge = document.getElementById('balanceBadge');
    if (!el) return;

    if (people.length === 0) {
      el.innerHTML = '<div class="empty-sub" style="padding:12px 0;color:var(--text3)">Add people to see balances</div>';
      if (badge) badge.textContent = '0';
      return;
    }

    if (badge) badge.textContent = people.length;

    el.innerHTML = people.map(p => {
      const bal = balances[p.id] || 0;
      const cls  = bal > 0.01 ? 'balance-positive' : bal < -0.01 ? 'balance-negative' : 'balance-zero';
      const sign = bal > 0.01 ? '+' : '';
      const label = bal > 0.01 ? 'gets back' : bal < -0.01 ? 'owes' : 'settled';
      return `
        <div class="balance-item">
          ${avatarHTML(p, 'avatar-sm')}
          <div class="balance-info">
            <div class="balance-name">${esc(p.name)}</div>
            <div style="font-size:11px;color:var(--text3)">${label}</div>
          </div>
          <div class="balance-amount ${cls}">${sign}${fmt(bal)}</div>
        </div>`;
    }).join('');
  }

  // ══════════════════════════════════════════════════════════
  //  QUICK SETTLE (dashboard panel)
  // ══════════════════════════════════════════════════════════
  function renderQuickSettle(settlements, badge) {
    const el = document.getElementById('quickSettleList');
    const badgeEl = document.getElementById('settleBadge');
    if (!el) return;
    if (badgeEl) badgeEl.textContent = settlements.length;

    if (settlements.length === 0) {
      el.innerHTML = '<div class="empty-sub" style="padding:12px 0;color:var(--text3)">All settled up 🎉</div>';
      return;
    }

    el.innerHTML = settlements.slice(0, 4).map(s => `
      <div class="settle-item">
        <strong>${esc(s.fromName)}</strong>
        <span class="settle-arrow">→</span>
        <strong>${esc(s.toName)}</strong>
        <span class="settle-amount">${fmt(s.amount)}</span>
      </div>
    `).join('');

    if (settlements.length > 4) {
      el.innerHTML += `<div style="color:var(--text3);font-size:12px;margin-top:8px">+${settlements.length - 4} more — see Settle tab</div>`;
    }
  }

  // ══════════════════════════════════════════════════════════
  //  RECENT EXPENSES (dashboard)
  // ══════════════════════════════════════════════════════════
  function renderRecentExpenses(expenses, people) {
    const el = document.getElementById('recentExpenses');
    if (!el) return;

    const recent = expenses.slice(0, 5);
    if (recent.length === 0) {
      el.innerHTML = '<div class="empty-sub" style="padding:12px 0;color:var(--text3)">No expenses yet</div>';
      return;
    }

    const nameMap = {};
    people.forEach(p => { nameMap[p.id] = p; });
    const baseCurrency = _getBaseCurrency();

    el.innerHTML = recent.map(e => {
      const payer = nameMap[e.paidBy];
      const icon  = ExpenseManager.getCategoryIcon(e.category);
      const displayAmount = e.baseAmount ?? e.amount;
      const hasConvertedView = e.originalCurrency && e.originalCurrency !== baseCurrency;
      return `
        <div class="expense-card">
          <div class="expense-cat-icon">${icon}</div>
          <div class="expense-info">
            <div class="expense-title">${esc(e.title)}</div>
            <div class="expense-meta">
              ${payer ? `<span class="expense-paidby">${avatarHTML(payer,'avatar-sm')} ${esc(payer.name)}</span>` : ''}
              <span class="expense-tag">${esc(e.category)}</span>
            </div>
          </div>
          <div class="expense-right">
            <div class="expense-amount">${fmt(displayAmount, baseCurrency)}</div>
            ${hasConvertedView ? `<div class="expense-subamount">${fmt(e.originalAmount, e.originalCurrency)}</div>` : ''}
            <div class="expense-date">${fmtDate(e.date)}</div>
          </div>
        </div>`;
    }).join('');
  }

  // ══════════════════════════════════════════════════════════
  //  FULL EXPENSES LIST (History tab)
  // ══════════════════════════════════════════════════════════
  function renderExpensesList(expenses, people, onDelete) {
    const listEl  = document.getElementById('expensesList');
    const emptyEl = document.getElementById('expensesEmpty');
    if (!listEl) return;

    const nameMap = {};
    people.forEach(p => { nameMap[p.id] = p; });
    const baseCurrency = _getBaseCurrency();

    if (expenses.length === 0) {
      listEl.innerHTML = '';
      if (emptyEl) emptyEl.classList.remove('hidden');
      return;
    }
    if (emptyEl) emptyEl.classList.add('hidden');

    listEl.innerHTML = expenses.map((e, idx) => {
      const payer = nameMap[e.paidBy];
      const icon  = ExpenseManager.getCategoryIcon(e.category);
      const displayAmount = e.baseAmount ?? e.amount;
      const hasConvertedView = e.originalCurrency && e.originalCurrency !== baseCurrency;
      return `
        <div class="expense-card" style="animation-delay:${idx * 0.04}s">
          <div class="expense-cat-icon">${icon}</div>
          <div class="expense-info">
            <div class="expense-title">${esc(e.title)}</div>
            <div class="expense-meta">
              ${payer ? `<span class="expense-paidby">${avatarHTML(payer,'avatar-sm')}&nbsp;${esc(payer.name)}</span>` : ''}
              <span class="expense-tag">${esc(e.category)}</span>
              <span class="expense-tag">${esc(e.method)}</span>
            </div>
          </div>
          <div class="expense-right">
            <div class="expense-amount">${fmt(displayAmount, baseCurrency)}</div>
            ${hasConvertedView ? `<div class="expense-subamount">${fmt(e.originalAmount, e.originalCurrency)} → ${fmt(displayAmount, baseCurrency)}</div>` : ''}
            <div class="expense-date">${fmtDate(e.date)}</div>
            <div class="expense-actions">
              <button class="exp-action-btn del" data-id="${e.id}" title="Delete">🗑</button>
            </div>
          </div>
        </div>`;
    }).join('');

    listEl.querySelectorAll('.exp-action-btn.del').forEach(btn => {
      btn.addEventListener('click', () => onDelete(btn.dataset.id));
    });
  }

  // ══════════════════════════════════════════════════════════
  //  SETTLE UP TAB
  // ══════════════════════════════════════════════════════════
  function renderSettleCards(settlements, people) {
    const grid  = document.getElementById('settleCards');
    const empty = document.getElementById('settleEmpty');
    if (!grid) return;

    const colorMap = {};
    people.forEach(p => { colorMap[p.name] = p.color; });

    if (settlements.length === 0) {
      grid.innerHTML = '';
      if (empty) empty.classList.remove('hidden');
      return;
    }
    if (empty) empty.classList.add('hidden');

    grid.innerHTML = settlements.map((s, i) => `
      <div class="settle-card" style="animation-delay:${i*0.06}s">
        <div class="settle-card-top">
          <div class="avatar" style="background:${colorMap[s.fromName] || '#555'}">${s.fromName.charAt(0).toUpperCase()}</div>
          <div class="settle-card-names">
            <div class="settle-from">${esc(s.fromName)}</div>
            <div class="settle-to-row">
              <span>pays</span>
              <span class="arrow-right">→</span>
              <div class="avatar avatar-sm" style="background:${colorMap[s.toName] || '#555'}">${s.toName.charAt(0).toUpperCase()}</div>
              <span>${esc(s.toName)}</span>
            </div>
          </div>
          <div class="settle-card-amount">${fmt(s.amount)}</div>
        </div>
        <button class="settle-mark-paid-btn"
          data-from="${esc(s.from)}"
          data-from-name="${esc(s.fromName)}"
          data-to="${esc(s.to)}"
          data-to-name="${esc(s.toName)}"
          data-amount="${s.amount}">
          ✓ Mark as Paid
        </button>
      </div>
    `).join('');
  }

  // ══════════════════════════════════════════════════════════
  //  PAID SETTLEMENTS LIST
  // ══════════════════════════════════════════════════════════
  function renderPaidSettlements(payments, onDelete) {
    const listEl  = document.getElementById('paidSettlementsList');
    const badgeEl = document.getElementById('paidSettleBadge');
    const panel   = document.getElementById('paidSettlementsPanel');
    if (!listEl) return;

    if (badgeEl) badgeEl.textContent = payments.length;

    if (payments.length === 0) {
      listEl.innerHTML = '<div class="empty-sub" style="padding:10px 0;color:var(--text3)">No completed payments yet.</div>';
      if (panel) panel.style.display = 'none';
      return;
    }

    if (panel) panel.style.display = '';

    listEl.innerHTML = payments.map(p => `
      <div class="paid-settle-row">
        <div class="paid-settle-info">
          <span class="paid-tag">PAID</span>
          <span class="paid-settle-names">
            <strong>${esc(p.fromName)}</strong>
            <span class="settle-arrow">→</span>
            <strong>${esc(p.toName)}</strong>
          </span>
          <span class="paid-settle-amount">${fmt(p.amount)}</span>
        </div>
        <div class="paid-settle-meta">
          <span class="paid-settle-date">${fmtDate(p.paidAt)}</span>
          <button class="paid-delete-btn" data-id="${esc(p.id)}" title="Undo payment">↩ Undo</button>
        </div>
      </div>
    `).join('');

    listEl.querySelectorAll('.paid-delete-btn').forEach(btn => {
      btn.addEventListener('click', () => onDelete(btn.dataset.id));
    });
  }

  // ══════════════════════════════════════════════════════════
  //  ADD EXPENSE MODAL — dynamic parts
  // ══════════════════════════════════════════════════════════

  /**
   * Populate the paid-by dropdown and participant chips.
   */
  function populateExpenseModal(people) {
    const settings = Storage.getSettings();
    const currencies = (typeof CurrencyConverter !== 'undefined' && CurrencyConverter.getSupportedCurrencies)
      ? CurrencyConverter.getSupportedCurrencies()
      : ['INR', 'USD', 'EUR', 'GBP'];

    // Paid by select
    const paidByEl = document.getElementById('expPaidBy');
    if (paidByEl) {
      paidByEl.innerHTML = people.map(p =>
        `<option value="${p.id}">${esc(p.name)}</option>`
      ).join('');
    }

    const expCurrencyEl = document.getElementById('expCurrency');
    if (expCurrencyEl) {
      const selectedCurrency = (settings.defaultCurrency || settings.baseCurrency || 'INR').toUpperCase();
      expCurrencyEl.innerHTML = currencies.map(code =>
        `<option value="${code}" ${code === selectedCurrency ? 'selected' : ''}>${code}</option>`
      ).join('');
    }

    // Participant chips (all selected by default)
    const chipsEl = document.getElementById('participantChips');
    if (chipsEl) {
      chipsEl.innerHTML = people.map(p => `
        <button class="participant-chip selected" data-id="${p.id}">
          ${avatarHTML(p, 'avatar-sm')} ${esc(p.name)}
        </button>
      `).join('');

      chipsEl.querySelectorAll('.participant-chip').forEach(chip => {
        chip.addEventListener('click', () => {
          chip.classList.toggle('selected');
          // Trigger re-render of split inputs
          document.dispatchEvent(new Event('participantsChanged'));
        });
      });
    }

    // Default date to today
    const dateEl = document.getElementById('expDate');
    if (dateEl && !dateEl.value) {
      dateEl.value = new Date().toISOString().split('T')[0];
    }

    showExpenseConversionHint('');
  }

  function getSelectedParticipants() {
    return Array.from(document.querySelectorAll('.participant-chip.selected'))
      .map(c => c.dataset.id);
  }

  /**
   * Render the split input area depending on method + participants.
   */
  function renderSplitInputArea(method, participantIds, people, amount) {
    const el = document.getElementById('splitInputArea');
    if (!el) return;
    const splitCurrency = getExpenseCurrency();

    if (method === 'equal') {
      const n = participantIds.length;
      if (n > 0 && amount > 0) {
        const each = (amount / n).toFixed(2);
        el.innerHTML = `
          <div class="split-input-grid">
            ${participantIds.map(id => {
              const p = people.find(x => x.id === id);
              if (!p) return '';
              return `<div class="split-row">
                ${avatarHTML(p,'avatar-sm')}
                <span class="split-row-name">${esc(p.name)}</span>
                <span style="font-family:var(--font-mono);font-size:13px;color:var(--accent)">${fmt(each, splitCurrency)}</span>
              </div>`;
            }).join('')}
          </div>`;
      } else {
        el.innerHTML = '';
      }
      return;
    }

    const labelMap = { custom: `${currencySymbol(splitCurrency)}amount`, percentage: '% share', shares: 'shares' };
    const label = labelMap[method] || '';

    el.innerHTML = `<div class="split-input-grid">
      ${participantIds.map(id => {
        const p = people.find(x => x.id === id);
        if (!p) return '';
        return `<div class="split-row">
          ${avatarHTML(p,'avatar-sm')}
          <span class="split-row-name">${esc(p.name)}</span>
          <input class="split-row-input" type="number" min="0"
            data-person-id="${id}"
            placeholder="${label}"
            oninput="document.dispatchEvent(new Event('splitInputChanged'))"/>
        </div>`;
      }).join('')}
    </div>`;
  }

  /**
   * Get raw split values from the inputs.
   */
  function getSplitInputValues() {
    const vals = {};
    document.querySelectorAll('.split-row-input').forEach(inp => {
      vals[inp.dataset.personId] = inp.value;
    });
    return vals;
  }

  /**
   * Show or update the split validation message.
   */
  function showSplitValidation(msg, isError) {
    const el = document.getElementById('splitValidation');
    if (!el) return;
    el.textContent = msg || '';
    el.className = 'split-validation ' + (msg ? (isError ? 'err' : 'ok') : '');
  }

  function showExpenseConversionHint(message, isError = false) {
    const el = document.getElementById('expConversionHint');
    if (!el) return;
    el.textContent = message || '';
    el.className = 'split-validation ' + (message ? (isError ? 'err' : 'ok') : '');
  }

  function getExpenseCurrency() {
    return (document.getElementById('expCurrency')?.value || _getBaseCurrency()).toUpperCase();
  }

  function _saveCurrencySettings(patch) {
    const current = Storage.getSettings();
    Storage.saveSettings({ ...current, ...patch });
  }

  async function _runDashboardConversion() {
    const fromEl = document.getElementById('fxFromCurrency');
    const toEl = document.getElementById('fxToCurrency');
    const amountEl = document.getElementById('fxAmount');
    const resultEl = document.getElementById('fxResult');
    if (!fromEl || !toEl || !amountEl || !resultEl || typeof CurrencyConverter === 'undefined') return;

    const amount = Number(amountEl.value || 0);
    if (!amount || amount <= 0) {
      resultEl.textContent = 'Converted value appears here';
      return;
    }

    resultEl.textContent = 'Converting...';
    const out = await CurrencyConverter.convert(amount, fromEl.value, toEl.value);
    if (!out.success) {
      resultEl.textContent = out.error || 'Conversion failed';
      return;
    }

    resultEl.textContent = `${fmt(out.originalAmount, out.from)} = ${fmt(out.convertedAmount, out.to)} @ ${out.rate.toFixed(4)}`;
  }

  function initCurrencyTools() {
    const settings = Storage.getSettings();
    const supported = (typeof CurrencyConverter !== 'undefined' && CurrencyConverter.getSupportedCurrencies)
      ? CurrencyConverter.getSupportedCurrencies()
      : ['INR', 'USD', 'EUR', 'GBP'];

    const baseCurrency = (settings.baseCurrency || 'INR').toUpperCase();
    const fromPref = (settings.defaultCurrency || baseCurrency).toUpperCase();
    const toPref = (settings.converterToCurrency || (baseCurrency === 'USD' ? 'INR' : 'USD')).toUpperCase();

    const badge = document.getElementById('baseCurrencyBadge');
    if (badge) badge.textContent = `BASE: ${baseCurrency}`;

    const fromEl = document.getElementById('fxFromCurrency');
    const toEl = document.getElementById('fxToCurrency');
    if (fromEl) {
      fromEl.innerHTML = supported.map(code => `<option value="${code}" ${code === fromPref ? 'selected' : ''}>${code}</option>`).join('');
      fromEl.addEventListener('change', () => {
        _saveCurrencySettings({ defaultCurrency: fromEl.value.toUpperCase() });
        _runDashboardConversion();
      });
    }

    if (toEl) {
      toEl.innerHTML = supported.map(code => `<option value="${code}" ${code === toPref ? 'selected' : ''}>${code}</option>`).join('');
      toEl.addEventListener('change', () => {
        _saveCurrencySettings({ converterToCurrency: toEl.value.toUpperCase() });
        _runDashboardConversion();
      });
    }

    const amountEl = document.getElementById('fxAmount');
    if (amountEl) amountEl.addEventListener('input', _runDashboardConversion);
  }

  async function updateExpenseConversionHint() {
    const amount = Number(document.getElementById('expAmount')?.value || 0);
    const expCurrency = getExpenseCurrency();
    const baseCurrency = _getBaseCurrency();

    if (!amount || amount <= 0) {
      showExpenseConversionHint('');
      return;
    }

    if (expCurrency === baseCurrency) {
      showExpenseConversionHint(`Stored as ${fmt(amount, baseCurrency)} in base currency.`);
      return;
    }

    showExpenseConversionHint('Converting to base currency...');
    const out = await CurrencyConverter.convert(amount, expCurrency, baseCurrency);
    if (!out.success) {
      showExpenseConversionHint(out.error || 'Currency conversion failed', true);
      return;
    }

    showExpenseConversionHint(`Will store ${fmt(out.convertedAmount, baseCurrency)} (from ${fmt(out.originalAmount, expCurrency)}).`);
  }

  // ══════════════════════════════════════════════════════════
  //  TAB NAVIGATION
  // ══════════════════════════════════════════════════════════
  function switchTab(tabId) {
    document.querySelectorAll('.tab-section').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));

    const section = document.getElementById(`tab-${tabId}`);
    if (section) section.classList.add('active');

    const navItem = document.querySelector(`.nav-item[data-tab="${tabId}"]`);
    if (navItem) navItem.classList.add('active');
  }

  // ══════════════════════════════════════════════════════════
  //  HELPERS
  // ══════════════════════════════════════════════════════════
  function setEl(id, content) {
    const el = document.getElementById(id);
    if (el) el.textContent = content;
  }

  function clearForm() {
    const ids = ['expTitle','expAmount','personNameInput'];
    ids.forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    const valid = document.getElementById('splitValidation');
    if (valid) { valid.textContent = ''; valid.className = 'split-validation'; }
    showExpenseConversionHint('');
  }

  return {
    nextColor, initColorIndex, avatarHTML, avatarInitial, esc, fmt, fmtDate,
    showToast, showModal, hideModal, hideAllModals,
    renderSidebarPeople,
    renderStats, renderBalancesList, renderQuickSettle,
    renderRecentExpenses, renderExpensesList,
    renderSettleCards, renderPaidSettlements,
    populateExpenseModal, getSelectedParticipants,
    renderSplitInputArea, getSplitInputValues, showSplitValidation,
    initCurrencyTools, getExpenseCurrency, showExpenseConversionHint, updateExpenseConversionHint,
    switchTab, setEl, clearForm,
  };
})();
