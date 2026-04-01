/**
 * storage.js — Persistent LocalStorage Manager
 * Handles all read/write operations to localStorage with
 * serialization, error handling, and default values.
 */

const Storage = (() => {
  const KEYS = {
    PEOPLE:   'fs_people',
    EXPENSES: 'fs_expenses',
    SETTINGS: 'fs_settings',
    PAYMENTS: 'fs_payments',
  };

  // ── Helpers ────────────────────────────────────────────────
  function _read(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      console.error(`[Storage] Failed to read "${key}":`, e);
      return null;
    }
  }

  function _write(key, data) {
    try {
      localStorage.setItem(key, JSON.stringify(data));
      return true;
    } catch (e) {
      console.error(`[Storage] Failed to write "${key}":`, e);
      return false;
    }
  }

  function _remove(key) {
    try {
      localStorage.removeItem(key);
    } catch (e) {
      console.error(`[Storage] Failed to remove "${key}":`, e);
    }
  }

  // ── People ─────────────────────────────────────────────────
  function getPeople() {
    return _read(KEYS.PEOPLE) || [];
  }

  function savePeople(people) {
    return _write(KEYS.PEOPLE, people);
  }

  function addPerson(person) {
    const people = getPeople();
    people.push(person);
    return savePeople(people);
  }

  function removePerson(id) {
    const people = getPeople().filter(p => p.id !== id);
    return savePeople(people);
  }

  // ── Expenses ───────────────────────────────────────────────
  function getExpenses() {
    return _read(KEYS.EXPENSES) || [];
  }

  function saveExpenses(expenses) {
    return _write(KEYS.EXPENSES, expenses);
  }

  function addExpense(expense) {
    const expenses = getExpenses();
    expenses.unshift(expense); // newest first
    return saveExpenses(expenses);
  }

  function removeExpense(id) {
    const expenses = getExpenses().filter(e => e.id !== id);
    return saveExpenses(expenses);
  }

  function getExpenseById(id) {
    return getExpenses().find(e => e.id === id) || null;
  }

  // ── Payments (recorded settlements) ────────────────────────
  function getPayments() {
    return _read(KEYS.PAYMENTS) || [];
  }

  function savePayments(payments) {
    return _write(KEYS.PAYMENTS, payments);
  }

  function addPayment(payment) {
    const payments = getPayments();
    payments.unshift(payment);
    return savePayments(payments);
  }

  function removePayment(id) {
    const payments = getPayments().filter(p => p.id !== id);
    return savePayments(payments);
  }

  // ── Settings ───────────────────────────────────────────────
  function getSettings() {
    const defaults = {
      currency: '₹',
      currencyCode: 'INR',
      baseCurrency: 'INR',
      defaultCurrency: 'INR',
      converterToCurrency: 'USD',
    };

    const saved = _read(KEYS.SETTINGS);
    if (!saved || typeof saved !== 'object') return defaults;
    return { ...defaults, ...saved };
  }

  function saveSettings(settings) {
    return _write(KEYS.SETTINGS, settings);
  }

  // ── Nuke everything (for dev/reset) ───────────────────────
  function clearAll() {
    Object.values(KEYS).forEach(_remove);
  }

  // ── Export info ────────────────────────────────────────────
  function exportData() {
    return {
      people:   getPeople(),
      expenses: getExpenses(),
      settings: getSettings(),
      exportedAt: new Date().toISOString(),
    };
  }

  return {
    getPeople, savePeople, addPerson, removePerson,
    getExpenses, saveExpenses, addExpense, removeExpense, getExpenseById,
    getPayments, savePayments, addPayment, removePayment,
    getSettings, saveSettings,
    clearAll, exportData,
  };
})();
