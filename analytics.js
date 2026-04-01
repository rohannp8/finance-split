/**
 * analytics.js — Charts & Financial Insights
 *
 * Manages Chart.js instances for:
 *   - Category pie chart
 *   - Monthly bar chart
 *   - Top spender leaderboard
 */

const Analytics = (() => {
  let pieChartInstance = null;
  let barChartInstance = null;

  const CHART_COLORS = [
    '#C8FF00', '#FF6B6B', '#4ECDC4', '#FFE66D',
    '#A8E6CF', '#FF8B94', '#B5B9FF', '#FFDAC1',
  ];

  const CHART_DEFAULTS = {
    color: '#999',
    font: { family: "'DM Sans', sans-serif", size: 12 },
  };

  // Apply global Chart.js defaults
  function initChartDefaults() {
    if (typeof Chart === 'undefined') return;
    Chart.defaults.color = CHART_DEFAULTS.color;
    Chart.defaults.font  = CHART_DEFAULTS.font;
  }

  function _getBaseCurrency() {
    return (Storage.getSettings()?.baseCurrency || 'INR').toUpperCase();
  }

  function _expenseAmount(expense) {
    return Number(expense?.baseAmount ?? expense?.amount ?? 0);
  }

  function _fmtCurrency(amount, code = _getBaseCurrency()) {
    try {
      return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: code,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(Number(amount) || 0);
    } catch (_) {
      return `${code} ${(Number(amount) || 0).toFixed(2)}`;
    }
  }

  // ── Category Breakdown (Pie) ───────────────────────────────
  function buildCategoryData(expenses) {
    const totals = {};
    expenses.forEach(e => {
      totals[e.category] = (totals[e.category] || 0) + _expenseAmount(e);
    });
    const labels = Object.keys(totals);
    const data   = Object.values(totals);
    return { labels, data };
  }

  function renderPieChart(expenses) {
    const canvas = document.getElementById('pieChart');
    if (!canvas) return;
    const baseCurrency = _getBaseCurrency();

    const { labels, data } = buildCategoryData(expenses);

    if (pieChartInstance) { pieChartInstance.destroy(); pieChartInstance = null; }

    if (labels.length === 0) {
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    pieChartInstance = new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels,
        datasets: [{
          data,
          backgroundColor: CHART_COLORS.slice(0, labels.length),
          borderColor: '#161616',
          borderWidth: 3,
          hoverBorderWidth: 4,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '65%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              padding: 14,
              usePointStyle: true,
              pointStyleWidth: 8,
              color: '#999',
              font: { size: 11 },
            },
          },
          tooltip: {
            backgroundColor: '#1E1E1E',
            borderColor: '#333',
            borderWidth: 1,
            callbacks: {
              label: ctx => {
                const total = ctx.dataset.data.reduce((a, b) => a + b, 0);
                const pct   = ((ctx.parsed / total) * 100).toFixed(1);
                return ` ${_fmtCurrency(ctx.parsed, baseCurrency)} (${pct}%)`;
              },
            },
          },
        },
      },
    });
  }

  // ── Monthly Spending (Bar) ─────────────────────────────────
  function buildMonthlyData(expenses) {
    const monthly = {};

    expenses.forEach(e => {
      const d   = new Date(e.date);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const lbl = d.toLocaleString('en-IN', { month: 'short', year: '2-digit' });
      if (!monthly[key]) monthly[key] = { label: lbl, amount: 0 };
      monthly[key].amount += _expenseAmount(e);
    });

    // Sort by date key
    const sorted = Object.entries(monthly).sort((a, b) => a[0].localeCompare(b[0]));
    return {
      labels: sorted.map(([, v]) => v.label),
      data:   sorted.map(([, v]) => parseFloat(v.amount.toFixed(2))),
    };
  }

  function renderBarChart(expenses) {
    const canvas = document.getElementById('barChart');
    if (!canvas) return;
    const baseCurrency = _getBaseCurrency();

    const { labels, data } = buildMonthlyData(expenses);

    if (barChartInstance) { barChartInstance.destroy(); barChartInstance = null; }

    if (labels.length === 0) {
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    barChartInstance = new Chart(canvas, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Total Spent',
          data,
          backgroundColor: 'rgba(200,255,0,0.15)',
          borderColor: '#C8FF00',
          borderWidth: 2,
          borderRadius: 6,
          hoverBackgroundColor: 'rgba(200,255,0,0.3)',
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: {
            grid: { color: '#222' },
            ticks: { color: '#666' },
          },
          y: {
            grid: { color: '#222' },
            ticks: {
              color: '#666',
              callback: v => _fmtCurrency(v, baseCurrency),
            },
            beginAtZero: true,
          },
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#1E1E1E',
            borderColor: '#333',
            borderWidth: 1,
            callbacks: {
              label: ctx => ` ${_fmtCurrency(ctx.parsed.y, baseCurrency)}`,
            },
          },
        },
      },
    });
  }

  // ── Leaderboard ────────────────────────────────────────────
  function buildLeaderboard(people, expenses) {
    const totals = {};
    people.forEach(p => { totals[p.id] = 0; });
    expenses.forEach(e => {
      if (totals[e.paidBy] !== undefined) totals[e.paidBy] += _expenseAmount(e);
    });

    return people
      .map(p => ({ ...p, paid: totals[p.id] || 0 }))
      .sort((a, b) => b.paid - a.paid);
  }

  function renderLeaderboard(people, expenses) {
    const el = document.getElementById('leaderboard');
    if (!el) return;
    const baseCurrency = _getBaseCurrency();

    const data = buildLeaderboard(people, expenses);
    const max  = data[0]?.paid || 1;
    const ranks = ['#1', '#2', '#3'];
    const rankClass = ['gold', 'silver', 'bronze'];

    if (data.length === 0 || data.every(d => d.paid === 0)) {
      el.innerHTML = '<div class="empty-state" style="padding:30px 0"><div class="empty-icon">🏆</div><div class="empty-sub">No spending data yet</div></div>';
      return;
    }

    el.innerHTML = data.map((person, i) => `
      <div class="leaderboard-item">
        <div class="lb-rank ${rankClass[i] || ''}">${ranks[i] || `#${i+1}`}</div>
        <div class="avatar avatar-sm" style="background:${person.color}">${person.name.charAt(0).toUpperCase()}</div>
        <div class="lb-info"><div class="lb-name">${_esc(person.name)}</div></div>
        <div class="lb-bar-wrap">
          <div class="lb-bar-track">
            <div class="lb-bar-fill" style="width:${max > 0 ? (person.paid/max*100) : 0}%"></div>
          </div>
        </div>
        <div class="lb-amount">${_fmtCurrency(person.paid, baseCurrency)}</div>
      </div>
    `).join('');
  }

  // ── Render All ─────────────────────────────────────────────
  function renderAll(people, expenses) {
    initChartDefaults();
    renderPieChart(expenses);
    renderBarChart(expenses);
    renderLeaderboard(people, expenses);
  }

  function _esc(str) {
    return String(str).replace(/[&<>"']/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  }

  return { renderAll, renderPieChart, renderBarChart, renderLeaderboard };
})();
