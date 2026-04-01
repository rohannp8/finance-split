/**
 * settlementEngine.js — Debt Minimization Algorithm
 *
 * Given a list of expenses and people, this module:
 *  1. Computes each person's net balance
 *  2. Identifies creditors (owed money) and debtors (owe money)
 *  3. Uses a greedy algorithm to produce the minimum number of
 *     transactions needed to settle all debts
 */

const SettlementEngine = (() => {

  /**
   * Compute net balance for every person.
   * Positive  → person is owed money (creditor)
   * Negative  → person owes money   (debtor)
   *
   * @param {Array} people   - array of person objects {id, name, ...}
   * @param {Array} expenses - array of expense objects
   * @returns {Object} { personId: netBalance }
   */
  function computeBalances(people, expenses) {
    const balances = {};

    // Initialize all to zero
    people.forEach(p => { balances[p.id] = 0; });

    expenses.forEach(exp => {
      // Payer gets credited the full amount
      if (balances[exp.paidBy] !== undefined) {
        balances[exp.paidBy] += exp.amount;
      }
      // Each participant is debited their share
      exp.splits.forEach(split => {
        if (balances[split.personId] !== undefined) {
          balances[split.personId] -= split.amount;
        }
      });
    });

    // Round to 2 decimal places to avoid floating-point drift
    Object.keys(balances).forEach(id => {
      balances[id] = Math.round(balances[id] * 100) / 100;
    });

    return balances;
  }

  /**
   * Minimize transactions using greedy two-pointer approach.
   *
   * Algorithm:
   *   - Sort creditors descending (most owed first)
   *   - Sort debtors ascending   (owes most first)
   *   - Greedily match largest debtor to largest creditor
   *   - Split/consume as amounts are matched
   *
   * @param {Object} balances - { personId: netBalance }
   * @param {Array}  people   - to resolve names
   * @returns {Array} settlements [{from, fromName, to, toName, amount}]
   */
  function computeSettlements(balances, people) {
    const nameMap = {};
    people.forEach(p => { nameMap[p.id] = p.name; });

    // Separate into creditors and debtors
    const creditors = []; // { id, amount }  amount > 0
    const debtors   = []; // { id, amount }  amount > 0 (absolute value)

    Object.entries(balances).forEach(([id, bal]) => {
      if (bal > 0.01) creditors.push({ id, amount: bal });
      else if (bal < -0.01) debtors.push({ id, amount: -bal });
    });

    // Sort descending by amount
    creditors.sort((a, b) => b.amount - a.amount);
    debtors.sort((a, b) => b.amount - a.amount);

    const settlements = [];
    let ci = 0, di = 0;

    while (ci < creditors.length && di < debtors.length) {
      const credit = creditors[ci];
      const debt   = debtors[di];

      const payment = Math.min(credit.amount, debt.amount);
      const rounded = Math.round(payment * 100) / 100;

      if (rounded > 0) {
        settlements.push({
          from:     debt.id,
          fromName: nameMap[debt.id] || 'Unknown',
          to:       credit.id,
          toName:   nameMap[credit.id] || 'Unknown',
          amount:   rounded,
        });
      }

      credit.amount -= payment;
      debt.amount   -= payment;

      if (credit.amount < 0.01) ci++;
      if (debt.amount < 0.01)   di++;
    }

    return settlements;
  }

  /**
   * Full pipeline: expenses + people + payments → settlements
   * Recorded payments offset balances so paid debts disappear.
   */
  function run(people, expenses, payments) {
    const balances = computeBalances(people, expenses);

    // Apply recorded payments to adjust balances
    if (payments && payments.length) {
      payments.forEach(p => {
        if (balances[p.from] !== undefined) balances[p.from] += p.amount;
        if (balances[p.to]   !== undefined) balances[p.to]   -= p.amount;
        // Round after each adjustment
        if (balances[p.from] !== undefined) balances[p.from] = Math.round(balances[p.from] * 100) / 100;
        if (balances[p.to]   !== undefined) balances[p.to]   = Math.round(balances[p.to]   * 100) / 100;
      });
    }

    const settlements = computeSettlements(balances, people);
    return { balances, settlements };
  }

  return { computeBalances, computeSettlements, run };
})();
