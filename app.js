/**
 * app.js — Main Application Controller
 *
 * Wires together all modules:
 *   UI ← → ExpenseManager ← → Storage
 *              ↕
 *       SettlementEngine
 *              ↕
 *          Analytics
 *
 * All user events are bound here.
 * State is derived fresh from Storage on every render cycle.
 */

(function AppController() {
  'use strict';

  // ── State ──────────────────────────────────────────────────
  let _deleteTargetId = null;    // id of expense pending deletion
  let _currentFilter  = 'all';   // active category filter
  let _searchQuery    = '';      // debounced search string
  let _splitMethod    = 'equal'; // current split method in form

  // ── Bootstrap ──────────────────────────────────────────────
  function init() {
    // Sync avatar color index with stored people count
    const storedPeople = Storage.getPeople();
    UI.initColorIndex(storedPeople.length);

    _bindNavigation();
    _bindSidebarButtons();
    _bindModalDismiss();
    _bindAddPersonForm();
    _bindAddExpenseForm();
    _bindExpenseFilters();
    _bindDeleteConfirm();
    _bindMobileMenu();
    _bindSettleMarkPaid();
    UI.initCurrencyTools();

    // Initial render
    renderAll();

    // Delay analytics render slightly so canvases are visible
    setTimeout(() => {
      Analytics.renderAll(Storage.getPeople(), Storage.getExpenses());
    }, 100);
  }

  // ── Full Render Cycle ──────────────────────────────────────
  /**
   * Re-reads all state from Storage and updates every UI panel.
   * Called after any mutation (add/remove person, add/delete expense).
   */
  function renderAll() {
    const people   = Storage.getPeople();
    const expenses = Storage.getExpenses();
    const payments = Storage.getPayments();
    const { balances, settlements } = SettlementEngine.run(people, expenses, payments);

    // Sidebar
    UI.renderSidebarPeople(people, handleRemovePerson);

    // Dashboard
    UI.renderStats(people, expenses, balances);
    UI.renderBalancesList(people, balances);
    UI.renderQuickSettle(settlements);
    UI.renderRecentExpenses(expenses, people);

    // Expenses tab
    _renderFilteredExpenses();

    // Settle tab
    UI.renderSettleCards(settlements, people);
    UI.renderPaidSettlements(payments, handleDeletePayment);
  }

  function _renderFilteredExpenses() {
    const people   = Storage.getPeople();
    const expenses = Storage.getExpenses();
    const filtered = ExpenseManager.filterExpenses(expenses, {
      search:   _searchQuery,
      category: _currentFilter,
    });
    UI.renderExpensesList(filtered, people, handleDeleteExpenseRequest);
  }

  // ── Navigation ─────────────────────────────────────────────
  function _bindNavigation() {
    document.querySelectorAll('.nav-item').forEach(btn => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab;
        if (!tab) return;
        UI.switchTab(tab);

        // Re-render analytics when switching to analytics tab
        if (tab === 'analytics') {
          Analytics.renderAll(Storage.getPeople(), Storage.getExpenses());
        }

        // Close mobile sidebar
        document.getElementById('sidebar').classList.remove('open');
      });
    });

    // "View all" link on dashboard recent panel
    document.querySelectorAll('[data-tab]').forEach(el => {
      if (el.classList.contains('nav-item')) return; // already bound
      el.addEventListener('click', () => {
        const tab = el.dataset.tab;
        if (tab) UI.switchTab(tab);
      });
    });
  }

  // ── Sidebar Buttons ────────────────────────────────────────
  function _bindSidebarButtons() {
    const openAddPerson = document.getElementById('openAddPersonBtn');
    if (openAddPerson) openAddPerson.addEventListener('click', openAddPersonModal);

    const dashAdd = document.getElementById('dashAddExpense');
    if (dashAdd) dashAdd.addEventListener('click', openAddExpenseModal);

    const expAdd = document.getElementById('expAddExpense');
    if (expAdd) expAdd.addEventListener('click', openAddExpenseModal);

    const topbarAdd = document.getElementById('topbarAddExpense');
    if (topbarAdd) topbarAdd.addEventListener('click', openAddExpenseModal);
  }

  // ── Mobile Menu ────────────────────────────────────────────
  function _bindMobileMenu() {
    const hamburger = document.getElementById('hamburger');
    const sidebar   = document.getElementById('sidebar');
    if (!hamburger || !sidebar) return;

    hamburger.addEventListener('click', () => {
      sidebar.classList.toggle('open');
    });

    // Close on outside click
    document.addEventListener('click', e => {
      if (sidebar.classList.contains('open') &&
          !sidebar.contains(e.target) &&
          e.target !== hamburger) {
        sidebar.classList.remove('open');
      }
    });
  }

  // ── Modal Dismiss ──────────────────────────────────────────
  function _bindModalDismiss() {
    // Close buttons inside modals
    document.querySelectorAll('.modal-close, [data-modal]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.modal;
        if (id) UI.hideModal(id);
        else UI.hideAllModals();
      });
    });

    // Click outside modal
    document.querySelectorAll('.modal-overlay').forEach(overlay => {
      overlay.addEventListener('click', e => {
        if (e.target === overlay) {
          UI.hideAllModals();
        }
      });
    });

    // Escape key
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') UI.hideAllModals();
    });
  }

  // ══════════════════════════════════════════════════════════
  //  ADD PERSON
  // ══════════════════════════════════════════════════════════
  function openAddPersonModal() {
    UI.clearForm();
    UI.showModal('addPersonModal');
    setTimeout(() => {
      const inp = document.getElementById('personNameInput');
      if (inp) inp.focus();
    }, 100);
  }

  function _bindAddPersonForm() {
    const confirmBtn = document.getElementById('confirmAddPerson');
    if (confirmBtn) confirmBtn.addEventListener('click', handleAddPerson);

    const input = document.getElementById('personNameInput');
    if (input) input.addEventListener('keydown', e => {
      if (e.key === 'Enter') handleAddPerson();
    });
  }

  function handleAddPerson() {
    const input = document.getElementById('personNameInput');
    const name  = (input?.value || '').trim();

    if (!name) {
      UI.showToast('Please enter a name', 'error');
      return;
    }

    // Duplicate check
    const people = Storage.getPeople();
    if (people.some(p => p.name.toLowerCase() === name.toLowerCase())) {
      UI.showToast(`"${name}" already exists`, 'error');
      return;
    }

    const person = {
      id:    Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      name,
      color: UI.nextColor(),
      addedAt: new Date().toISOString(),
    };

    Storage.addPerson(person);
    UI.hideModal('addPersonModal');
    UI.clearForm();
    UI.showToast(`${name} added!`, 'success');
    renderAll();
  }

  function handleRemovePerson(id) {
    const people  = Storage.getPeople();
    const person  = people.find(p => p.id === id);
    if (!person) return;

    // Remove person and all expenses they are part of
    Storage.removePerson(id);

    // Also clean expenses where this person was payer or participant
    const expenses = Storage.getExpenses();
    const cleaned  = expenses.filter(e =>
      e.paidBy !== id && !e.participants.includes(id)
    );
    Storage.saveExpenses(cleaned);

    UI.showToast(`${person.name} removed`, 'info');
    renderAll();
    Analytics.renderAll(Storage.getPeople(), Storage.getExpenses());
  }

  // ══════════════════════════════════════════════════════════
  //  ADD EXPENSE FORM
  // ══════════════════════════════════════════════════════════
  function openAddExpenseModal() {
    const people = Storage.getPeople();

    if (people.length < 2) {
      UI.showToast('Add at least 2 people first', 'error');
      return;
    }

    // Reset state
    _splitMethod = 'equal';

    UI.populateExpenseModal(people);
    _resetSplitMethodTabs();
    _refreshSplitArea();
    UI.showSplitValidation('', false);
    UI.updateExpenseConversionHint();
    UI.showModal('addExpenseModal');

    setTimeout(() => {
      const inp = document.getElementById('expTitle');
      if (inp) inp.focus();
    }, 120);
  }

  function _bindAddExpenseForm() {
    // Split method tabs
    const splitTabs = document.getElementById('splitMethodTabs');
    if (splitTabs) {
      splitTabs.addEventListener('click', e => {
        const btn = e.target.closest('.split-tab');
        if (!btn) return;
        _splitMethod = btn.dataset.method;
        _resetSplitMethodTabs();
        _refreshSplitArea();
        _validateSplitLive();
      });
    }

    // Participant changes trigger split re-render
    document.addEventListener('participantsChanged', () => {
      _refreshSplitArea();
      _validateSplitLive();
    });

    // Amount change updates equal split preview
    document.getElementById('expAmount')?.addEventListener('input', () => {
      _refreshSplitArea();
      _validateSplitLive();
      UI.updateExpenseConversionHint();
    });

    document.getElementById('expCurrency')?.addEventListener('change', () => {
      const settings = Storage.getSettings();
      Storage.saveSettings({ ...settings, defaultCurrency: UI.getExpenseCurrency() });
      UI.updateExpenseConversionHint();
    });

    // Split input changed → live validate
    document.addEventListener('splitInputChanged', _validateSplitLive);

    // Confirm button
    const confirmBtn = document.getElementById('confirmAddExpense');
    if (confirmBtn) confirmBtn.addEventListener('click', () => {
      handleAddExpense();
    });
  }

  function _resetSplitMethodTabs() {
    document.querySelectorAll('.split-tab').forEach(tab => {
      tab.classList.toggle('active', tab.dataset.method === _splitMethod);
    });
  }

  function _refreshSplitArea() {
    const people  = Storage.getPeople();
    const amount  = parseFloat(document.getElementById('expAmount')?.value) || 0;
    const participants = UI.getSelectedParticipants();
    UI.renderSplitInputArea(_splitMethod, participants, people, amount);
  }

  function _validateSplitLive() {
    const amount = parseFloat(document.getElementById('expAmount')?.value) || 0;
    const participants = UI.getSelectedParticipants();
    if (_splitMethod === 'equal' || participants.length === 0 || amount === 0) {
      UI.showSplitValidation('', false);
      return;
    }

    const rawValues = UI.getSplitInputValues();
    const err = ExpenseManager.validateSplitInputs(_splitMethod, amount, rawValues, participants);
    if (err) {
      UI.showSplitValidation(err, true);
    } else {
      UI.showSplitValidation('✓ Split looks good', false);
    }
  }

  async function handleAddExpense() {
    const title    = document.getElementById('expTitle')?.value || '';
    const amount   = document.getElementById('expAmount')?.value || '';
    const paidBy   = document.getElementById('expPaidBy')?.value || '';
    const category = document.getElementById('expCategory')?.value || 'Other';
    const date     = document.getElementById('expDate')?.value || '';
    const currency = UI.getExpenseCurrency();

    const participants = UI.getSelectedParticipants();
    const rawValues    = UI.getSplitInputValues();
    const people       = Storage.getPeople();

    // Pre-flight validation of split inputs
    const splitErr = ExpenseManager.validateSplitInputs(
      _splitMethod, parseFloat(amount), rawValues, participants
    );
    if (splitErr && _splitMethod !== 'equal') {
      UI.showSplitValidation(splitErr, true);
      UI.showToast(splitErr, 'error');
      return;
    }

    const result = await ExpenseManager.createExpense({
      title, amount, paidBy, category, date,
      participants,
      method: _splitMethod,
      rawValues,
      currency,
    });

    if (!result.success) {
      UI.showToast(result.errors[0] || 'Could not add expense', 'error');
      return;
    }

    UI.hideModal('addExpenseModal');
    UI.showToast(`"${result.expense.title}" added!`, 'success');
    renderAll();
    Analytics.renderAll(Storage.getPeople(), Storage.getExpenses());
  }

  // ══════════════════════════════════════════════════════════
  //  SETTLE UP — MARK AS PAID
  // ══════════════════════════════════════════════════════════
  function _bindSettleMarkPaid() {
    // Event delegation on the settle cards grid
    document.getElementById('settleCards').addEventListener('click', e => {
      const btn = e.target.closest('.settle-mark-paid-btn');
      if (!btn) return;
      handleMarkPaid({
        from:     btn.dataset.from,
        fromName: btn.dataset.fromName,
        to:       btn.dataset.to,
        toName:   btn.dataset.toName,
        amount:   parseFloat(btn.dataset.amount),
      });
    });
  }

  function handleMarkPaid(settlement) {
    const payment = {
      id:       Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      from:     settlement.from,
      fromName: settlement.fromName,
      to:       settlement.to,
      toName:   settlement.toName,
      amount:   settlement.amount,
      paidAt:   new Date().toISOString(),
    };
    Storage.addPayment(payment);
    UI.showToast(`${settlement.fromName} → ${settlement.toName} marked as paid ✓`, 'success');
    renderAll();
    Analytics.renderAll(Storage.getPeople(), Storage.getExpenses());
  }

  function handleDeletePayment(id) {
    Storage.removePayment(id);
    UI.showToast('Payment undone', 'info');
    renderAll();
    Analytics.renderAll(Storage.getPeople(), Storage.getExpenses());
  }

  // ══════════════════════════════════════════════════════════
  //  DELETE EXPENSE
  // ══════════════════════════════════════════════════════════
  function handleDeleteExpenseRequest(id) {
    const exp = Storage.getExpenseById(id);
    if (!exp) return;

    _deleteTargetId = id;
    const nameEl = document.getElementById('deleteExpenseName');
    if (nameEl) nameEl.textContent = exp.title;
    UI.showModal('deleteConfirmModal');
  }

  function _bindDeleteConfirm() {
    const btn = document.getElementById('confirmDeleteBtn');
    if (btn) btn.addEventListener('click', handleConfirmDelete);
  }

  function handleConfirmDelete() {
    if (!_deleteTargetId) return;
    ExpenseManager.deleteExpense(_deleteTargetId);
    UI.hideModal('deleteConfirmModal');
    UI.showToast('Expense deleted', 'info');
    _deleteTargetId = null;
    renderAll();
    Analytics.renderAll(Storage.getPeople(), Storage.getExpenses());
  }

  // ══════════════════════════════════════════════════════════
  //  EXPENSE FILTERS
  // ══════════════════════════════════════════════════════════
  function _bindExpenseFilters() {
    // Category chips
    document.querySelectorAll('#filterChips .chip').forEach(chip => {
      chip.addEventListener('click', () => {
        document.querySelectorAll('#filterChips .chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        _currentFilter = chip.dataset.cat;
        _renderFilteredExpenses();
      });
    });

    // Search (debounced)
    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
      let debounceTimer;
      searchInput.addEventListener('input', () => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          _searchQuery = searchInput.value.trim();
          _renderFilteredExpenses();
        }, 250);
      });
    }
  }

  // ── Kick off ───────────────────────────────────────────────
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
