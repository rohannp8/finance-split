/**
 * expenseManager.js — Expense Creation, Validation & Deletion
 *
 * Handles all business logic for expenses:
 *   - Building expense objects
 *   - Validating split inputs
 *   - Computing splits for each method
 *   - Delegating persistence to Storage
 */

const ExpenseManager = (() => {

  const CATEGORIES = {
    Food:      '🍜',
    Travel:    '✈',
    Rent:      '🏠',
    Utilities: '⚡',
    Shopping:  '🛍',
    Other:     '◎',
  };

  function getCategoryIcon(cat) {
    return CATEGORIES[cat] || '◎';
  }

  function getAllCategories() {
    return Object.entries(CATEGORIES).map(([name, icon]) => ({ name, icon }));
  }

  // ── Unique ID ───────────────────────────────────────────────
  function _uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  // ── Validation ─────────────────────────────────────────────
  /**
   * Validate a new expense form.
   * Returns { valid: bool, errors: string[] }
   */
  function validate(data) {
    const errors = [];
    if (!data.title || data.title.trim().length < 1)
      errors.push('Title is required');
    if (!data.amount || isNaN(data.amount) || data.amount <= 0)
      errors.push('Amount must be greater than 0');
    if (!data.paidBy)
      errors.push('Please select who paid');
    if (!data.participants || data.participants.length < 1)
      errors.push('Select at least 1 participant');
    if (!data.splits || data.splits.length === 0)
      errors.push('Splits could not be computed');

    // Validate split totals
    const splitTotal = data.splits.reduce((s, sp) => s + sp.amount, 0);
    if (Math.abs(splitTotal - data.amount) > 0.05)
      errors.push(`Split total (${splitTotal.toFixed(2)}) must equal expense amount (${data.amount})`);

    return { valid: errors.length === 0, errors };
  }

  // ── Split Computation ──────────────────────────────────────
  /**
   * Equal split: divide total evenly, spread rounding remainder.
   */
  function computeEqualSplit(amount, participantIds) {
    const n = participantIds.length;
    if (n === 0) return [];
    const each = Math.floor((amount / n) * 100) / 100;
    const remainder = Math.round((amount - each * n) * 100) / 100;

    return participantIds.map((id, i) => ({
      personId: id,
      amount: i === 0 ? each + remainder : each,
    }));
  }

  /**
   * Custom split: use directly-entered amounts.
   * rawAmounts = { personId: numberString }
   */
  function computeCustomSplit(rawAmounts, participantIds) {
    return participantIds.map(id => ({
      personId: id,
      amount: Math.round((parseFloat(rawAmounts[id]) || 0) * 100) / 100,
    }));
  }

  /**
   * Percentage split: percentages → monetary amounts.
   * rawPcts = { personId: numberString }
   */
  function computePercentageSplit(amount, rawPcts, participantIds) {
    return participantIds.map(id => ({
      personId: id,
      amount: Math.round(amount * ((parseFloat(rawPcts[id]) || 0) / 100) * 100) / 100,
    }));
  }

  /**
   * Share split: distribute proportionally by share count.
   * rawShares = { personId: numberString }
   */
  function computeShareSplit(amount, rawShares, participantIds) {
    const totalShares = participantIds.reduce(
      (s, id) => s + (parseFloat(rawShares[id]) || 1), 0
    );
    return participantIds.map(id => {
      const shares = parseFloat(rawShares[id]) || 1;
      return {
        personId: id,
        amount: Math.round((amount * (shares / totalShares)) * 100) / 100,
      };
    });
  }

  /**
   * Validate totals for non-equal methods.
   * Returns null if valid, or an error string.
   */
  function validateSplitInputs(method, amount, rawValues, participantIds) {
    if (method === 'equal') return null;
    if (participantIds.length === 0) return 'Select at least 1 participant';

    let total = 0;
    participantIds.forEach(id => {
      total += parseFloat(rawValues[id]) || 0;
    });

    if (method === 'percentage') {
      const diff = Math.abs(total - 100);
      if (diff > 0.1) return `Percentages sum to ${total.toFixed(1)}% — must equal 100%`;
      return null;
    }

    if (method === 'custom') {
      const diff = Math.abs(total - amount);
      if (diff > 0.05) return `Custom amounts sum to ${total.toFixed(2)} — must equal ${amount.toFixed(2)}`;
      return null;
    }

    // shares: any positive values are fine
    if (method === 'shares') {
      const allPositive = participantIds.every(id => (parseFloat(rawValues[id]) || 0) > 0);
      if (!allPositive) return 'All share values must be greater than 0';
      return null;
    }

    return null;
  }

  // ── Create Expense ─────────────────────────────────────────
  /**
   * Build & save a new expense.
   * @param {Object} formData - raw form values
   * @returns { success: bool, expense?, errors? }
   */
  async function createExpense(formData) {
    const {
      title, amount, paidBy, category, date,
      participants, method, rawValues, currency,
    } = formData;

    const amt = parseFloat(amount);
    const settings = Storage.getSettings();
    const baseCurrency = settings.baseCurrency || 'INR';
    const originalCurrency = (currency || settings.defaultCurrency || baseCurrency).toUpperCase();

    let conversionRate = 1;
    let finalAmount = amt;

    if (originalCurrency !== baseCurrency) {
      const conversion = await CurrencyConverter.convert(amt, originalCurrency, baseCurrency);
      if (!conversion.success) {
        return { success: false, errors: [conversion.error || 'Currency conversion failed'] };
      }
      conversionRate = conversion.rate;
      finalAmount = conversion.convertedAmount;
    }

    // Compute splits
    let splits = [];
    if (method === 'equal')      splits = computeEqualSplit(amt, participants);
    if (method === 'custom')     splits = computeCustomSplit(rawValues, participants);
    if (method === 'percentage') splits = computePercentageSplit(amt, rawValues, participants);
    if (method === 'shares')     splits = computeShareSplit(amt, rawValues, participants);

    if (originalCurrency !== baseCurrency) {
      splits = splits.map(s => ({
        ...s,
        amount: Math.round((s.amount * conversionRate) * 100) / 100,
      }));

      // Keep split sum equal to final amount after rounding conversion.
      const splitSum = splits.reduce((sum, s) => sum + s.amount, 0);
      const diff = Math.round((finalAmount - splitSum) * 100) / 100;
      if (splits.length > 0 && Math.abs(diff) > 0) {
        splits[0].amount = Math.round((splits[0].amount + diff) * 100) / 100;
      }
    }

    const expense = {
      id:           _uid(),
      title:        title.trim(),
      amount:       finalAmount,
      baseAmount:   finalAmount,
      baseCurrency,
      originalAmount: amt,
      originalCurrency,
      conversionRate,
      paidBy,
      category:     category || 'Other',
      date:         date || new Date().toISOString().split('T')[0],
      participants,
      method,
      splits,
      createdAt:    new Date().toISOString(),
    };

    const { valid, errors } = validate({ ...expense, participants, splits });
    if (!valid) return { success: false, errors };

    Storage.addExpense(expense);
    return { success: true, expense };
  }

  // ── Delete Expense ─────────────────────────────────────────
  function deleteExpense(id) {
    Storage.removeExpense(id);
  }

  // ── Getters ────────────────────────────────────────────────
  function getAll() { return Storage.getExpenses(); }

  function filterExpenses(expenses, { search = '', category = 'all' } = {}) {
    return expenses.filter(exp => {
      const matchCat = category === 'all' || exp.category === category;
      const matchSearch = !search ||
        exp.title.toLowerCase().includes(search.toLowerCase());
      return matchCat && matchSearch;
    });
  }

  function getTotalSpent(expenses) {
    return expenses.reduce((s, e) => s + e.amount, 0);
  }

  return {
    createExpense, deleteExpense,
    getAll, filterExpenses, getTotalSpent,
    getCategoryIcon, getAllCategories,
    computeEqualSplit, computeCustomSplit,
    computePercentageSplit, computeShareSplit,
    validateSplitInputs,
  };
})();
