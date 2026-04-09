/**
 * BI + Accounting Control — Dashboard
 * Query logic, calculations, and rendering.
 */

(function () {
  'use strict';

  // ── DOM References ──────────────────────────────────────────
  const filterDate     = document.getElementById('filterDate');
  const filterBusiness = document.getElementById('filterBusiness');
  const valSales       = document.getElementById('valSales');
  const valExpenses    = document.getElementById('valExpenses');
  const valProfit      = document.getElementById('valProfit');
  const countSales     = document.getElementById('countSales');
  const countExpenses  = document.getElementById('countExpenses');
  const badgeProfit    = document.getElementById('badgeProfit');
  const barSales       = document.getElementById('barSales');
  const barExpenses    = document.getElementById('barExpenses');
  const breakdownList  = document.getElementById('breakdownList');
  const pbSales        = document.getElementById('pbSales');
  const pbExpenses     = document.getElementById('pbExpenses');
  const pbProfit       = document.getElementById('pbProfit');
  const pbExpenseCount = document.getElementById('pbExpenseCount');
  const profitExpenseList = document.getElementById('profitExpenseList');
  const topExpDayBtn   = document.getElementById('topExpDayBtn');
  const topExpWeekBtn  = document.getElementById('topExpWeekBtn');
  const topExpensesList = document.getElementById('topExpensesList');
  const bizScoreValue  = document.getElementById('bizScoreValue');
  const bizScoreLabel  = document.getElementById('bizScoreLabel');
  const bizScoreNote   = document.getElementById('bizScoreNote');
  const txnList        = document.getElementById('txnList');
  const emptyState     = document.getElementById('emptyState');
  const pillSale       = document.getElementById('pillSale');
  const pillExpense    = document.getElementById('pillExpense');

  let breakdownType = 'sale';
  let topExpenseRange = 'day';

  // Note: Business names are now managed globally via Config.

  // ── Initialise ──────────────────────────────────────────────
  function init() {
    setDefaultDate();
    populateBusinesses();
    bindEvents();
    checkAlerts();
    refresh();
  }

  function checkAlerts() {
    if(window.AlertEngine) {
      const active = window.AlertEngine.scan();
      const badge = document.getElementById('notificationBadge');
      if(badge) {
        badge.style.display = active.length > 0 ? 'block' : 'none';
      }
    }
  }

  function populateBusinesses() {
    const biz = Config.get().businesses;
    filterBusiness.innerHTML = '<option value="all">All Businesses</option>';
    Object.entries(biz).forEach(([id, name]) => {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = name;
      filterBusiness.appendChild(opt);
    });
  }

  function setDefaultDate() {
    const today = new Date();
    filterDate.value = formatDateISO(today);
  }

  function formatDateISO(d) {
    const yyyy = d.getFullYear();
    const mm   = String(d.getMonth() + 1).padStart(2, '0');
    const dd   = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  function bindEvents() {
    filterDate.addEventListener('change', refresh);
    filterBusiness.addEventListener('change', refresh);
    pillSale.addEventListener('click', () => { breakdownType = 'sale';    updatePills(); renderBreakdown(); });
    pillExpense.addEventListener('click', () => { breakdownType = 'expense'; updatePills(); renderBreakdown(); });
    topExpDayBtn.addEventListener('click', () => {
      topExpenseRange = 'day';
      updateTopExpenseToggle();
      renderTopExpenses();
    });
    topExpWeekBtn.addEventListener('click', () => {
      topExpenseRange = 'week';
      updateTopExpenseToggle();
      renderTopExpenses();
    });
  }

  function updatePills() {
    pillSale.classList.toggle('active', breakdownType === 'sale');
    pillExpense.classList.toggle('active', breakdownType === 'expense');
  }

  function updateTopExpenseToggle() {
    topExpDayBtn.classList.toggle('active', topExpenseRange === 'day');
    topExpWeekBtn.classList.toggle('active', topExpenseRange === 'week');
  }

  // ── Data Layer ──────────────────────────────────────────────
  function getAllTransactions() {
    return JSON.parse(localStorage.getItem('transactions') || '[]');
  }

  /**
   * Fetch & filter transactions.
   * @returns {{ sales: Array, expenses: Array, all: Array }}
   */
  function fetchFiltered() {
    const all  = getAllTransactions();
    const date = filterDate.value;
    const biz  = filterBusiness.value;

    const filtered = all.filter(t => {
      const matchDate = t.date === date;
      const matchBiz  = biz === 'all' || t.business_id === biz;
      return matchDate && matchBiz;
    });

    const sales    = filtered.filter(t => t.type === 'sale');
    const expenses = filtered.filter(t => t.type === 'expense');

    return { sales, expenses, all: filtered };
  }

  // ── Calculations ────────────────────────────────────────────
  function sum(arr) {
    return arr.reduce((acc, t) => acc + (parseFloat(t.amount) || 0), 0);
  }

  function groupByCategory(arr) {
    const map = {};
    arr.forEach(t => {
      if (!map[t.category]) map[t.category] = 0;
      map[t.category] += parseFloat(t.amount) || 0;
    });
    // Sort descending
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }

  // ── Render ──────────────────────────────────────────────────
  let _data = null; // cache for breakdown toggle

  function refresh() {
    _data = fetchFiltered();
    const { sales, expenses, all } = _data;

    const totalSales    = sum(sales);
    const totalExpenses = sum(expenses);
    const profit        = totalSales - totalExpenses;

    // KPI values with animated count-up
    animateValue(valSales,    totalSales);
    animateValue(valExpenses, totalExpenses);
    animateValue(valProfit,   profit);

    countSales.textContent    = `${sales.length} transaction${sales.length !== 1 ? 's' : ''}`;
    countExpenses.textContent = `${expenses.length} transaction${expenses.length !== 1 ? 's' : ''}`;

    // Profit badge
    if (profit > 0) {
      badgeProfit.textContent = '▲ Profit';
      badgeProfit.className = 'kpi-badge positive';
    } else if (profit < 0) {
      badgeProfit.textContent = '▼ Loss';
      badgeProfit.className = 'kpi-badge negative';
    } else {
      badgeProfit.textContent = '— Break-even';
      badgeProfit.className = 'kpi-badge neutral';
    }

    // Bar chart
    renderBars(totalSales, totalExpenses);

    // Breakdown
    renderBreakdown();
    renderDailyProfitBreakdown(totalSales, totalExpenses, profit, expenses);
    renderTopExpenses();
    renderBusinessScore(totalSales, totalExpenses);

    // Recent transactions
    renderRecent(all);
  }

  /** Animate a KPI value from 0 to target */
  function animateValue(el, target) {
    const duration = 600;
    const start = performance.now();
    const from  = 0;

    function tick(now) {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      // ease-out quad
      const ease = 1 - (1 - progress) * (1 - progress);
      const current = from + (target - from) * ease;
      el.textContent = formatCurrency(current);
      if (progress < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  function formatCurrency(n) {
    const abs = Math.abs(n);
    const formatted = abs.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
    return (n < 0 ? '-₹' : '₹') + formatted;
  }

  /** Render the horizontal comparison bars */
  function renderBars(sales, expenses) {
    const max = Math.max(sales, expenses, 1);
    const salesPct   = (sales / max) * 100;
    const expensesPct = (expenses / max) * 100;

    barSales.style.width   = Math.max(salesPct, 8) + '%';
    barExpenses.style.width = Math.max(expensesPct, 8) + '%';

    // Add amount labels
    barSales.innerHTML   = `<span class="bar-label">Sales</span><span class="bar-amount">${formatCurrency(sales)}</span>`;
    barExpenses.innerHTML = `<span class="bar-label">Expenses</span><span class="bar-amount">${formatCurrency(expenses)}</span>`;
  }

  /** Render category breakdown rows */
  function renderBreakdown() {
    if (!_data) return;
    const source = breakdownType === 'sale' ? _data.sales : _data.expenses;
    const grouped = groupByCategory(source);

    if (grouped.length === 0) {
      breakdownList.innerHTML = `<div class="breakdown-empty">No ${breakdownType === 'sale' ? 'sales' : 'expenses'} to show.</div>`;
      return;
    }

    const maxVal = grouped[0][1];
    breakdownList.innerHTML = grouped.map(([cat, amt]) => {
      const pct = (amt / maxVal) * 100;
      const fillClass = breakdownType === 'sale' ? 'fill-sale' : 'fill-expense';
      return `
        <div class="breakdown-row">
          <span class="breakdown-name">${escapeHtml(cat)}</span>
          <div class="breakdown-bar-wrap">
            <div class="breakdown-bar-fill ${fillClass}" style="width:${pct}%"></div>
          </div>
          <span class="breakdown-amount">${formatCurrency(amt)}</span>
        </div>`;
    }).join('');
  }

  function renderDailyProfitBreakdown(totalSales, totalExpenses, profit, expenses) {
    pbSales.textContent = formatCurrency(totalSales).replace('-', '');
    pbExpenses.textContent = formatCurrency(totalExpenses).replace('-', '');
    pbProfit.textContent = formatCurrency(profit);
    pbProfit.classList.toggle('positive', profit > 0);
    pbProfit.classList.toggle('negative', profit < 0);

    const grouped = groupByCategory(expenses);
    pbExpenseCount.textContent = `${grouped.length} categor${grouped.length === 1 ? 'y' : 'ies'}`;

    if (grouped.length === 0 || totalExpenses <= 0) {
      profitExpenseList.innerHTML = '<div class="profit-empty">No expenses for the selected day.</div>';
      return;
    }

    profitExpenseList.innerHTML = grouped.map(([category, amount]) => {
      const contribution = (amount / totalExpenses) * 100;
      const width = Math.max(contribution, 2);
      return `
        <div class="profit-expense-row">
          <div class="profit-expense-top">
            <span class="profit-expense-name">${escapeHtml(category)}</span>
            <span class="profit-expense-meta">${formatCurrency(amount).replace('-', '')} | ${contribution.toFixed(1)}%</span>
          </div>
          <div class="profit-expense-track">
            <div class="profit-expense-fill" style="width:${width}%"></div>
          </div>
        </div>
      `;
    }).join('');
  }

  function renderTopExpenses() {
    const selectedDate = filterDate.value;
    const selectedBusiness = filterBusiness.value;
    const all = getAllTransactions();

    const trailingWeekDates = new Set(getTrailingDateWindow(selectedDate, 7));
    const inScopeExpenses = all.filter(t => {
      if (t.status === 'rejected') return false;
      if (t.type !== 'expense') return false;
      if (selectedBusiness !== 'all' && t.business_id !== selectedBusiness) return false;
      if (topExpenseRange === 'day') return t.date === selectedDate;
      return trailingWeekDates.has(t.date);
    });

    const totalExpense = sum(inScopeExpenses);
    const grouped = groupByCategory(inScopeExpenses);
    const top5 = grouped.slice(0, 5);

    if (top5.length === 0 || totalExpense <= 0) {
      const periodText = topExpenseRange === 'day' ? 'day' : 'week';
      topExpensesList.innerHTML = `<div class="top-expenses-empty">No expense data for selected ${periodText}.</div>`;
      return;
    }

    topExpensesList.innerHTML = top5.map(([category, amount], idx) => {
      const pct = (amount / totalExpense) * 100;
      return `
        <div class="top-expense-row">
          <span class="top-expense-rank">${idx + 1}</span>
          <span class="top-expense-category">${escapeHtml(category)}</span>
          <div class="top-expense-right">
            <span class="top-expense-amount">${formatCurrency(amount).replace('-', '')}</span>
            <span class="top-expense-share">${pct.toFixed(1)}% of total</span>
          </div>
        </div>
      `;
    }).join('');
  }

  function getTrailingDateWindow(dateStr, days) {
    const dates = [];
    const base = new Date(dateStr + 'T00:00:00');
    for (let i = 0; i < days; i += 1) {
      const d = new Date(base);
      d.setDate(base.getDate() - i);
      dates.push(formatDateISO(d));
    }
    return dates;
  }

  function clamp(n, min, max) {
    return Math.max(min, Math.min(max, n));
  }

  function renderBusinessScore(totalSales, totalExpenses) {
    const profit = totalSales - totalExpenses;
    const profitMargin = totalSales > 0 ? (profit / totalSales) * 100 : -100;
    const expenseRatio = totalSales > 0 ? (totalExpenses / totalSales) * 100 : 200;

    const marginScore = clamp(((profitMargin + 20) / 50) * 100, 0, 100);
    const expenseScore = clamp(((120 - expenseRatio) / 70) * 100, 0, 100);
    const score = Math.round((marginScore * 0.6) + (expenseScore * 0.4));

    let label = 'Poor';
    let labelClass = 'poor';
    if (score >= 70) {
      label = 'Good';
      labelClass = 'good';
    } else if (score >= 45) {
      label = 'Average';
      labelClass = 'average';
    }

    bizScoreValue.textContent = String(score);
    bizScoreLabel.textContent = label;
    bizScoreLabel.className = `business-score-label ${labelClass}`;
    bizScoreNote.textContent = `Margin ${profitMargin.toFixed(1)}% | Expense ratio ${expenseRatio.toFixed(1)}%`;
  }

  /** Render recent transaction list */
  function renderRecent(all) {
    if (all.length === 0) {
      txnList.innerHTML = '';
      emptyState.classList.add('show');
      return;
    }

    emptyState.classList.remove('show');
    // Show most recent first (by created_at)
    const sorted = [...all].sort((a, b) => {
      return new Date(b.created_at) - new Date(a.created_at);
    });

    txnList.innerHTML = sorted.slice(0, 10).map(t => {
      const sign     = t.type === 'sale' ? '+' : '-';
      const bizName  = Config.getBizName(t.business_id);
      const noteHtml = t.note ? `<div class="txn-note">${escapeHtml(t.note)}</div>` : `<div class="txn-note">${bizName}</div>`;
      return `
        <div class="txn-item">
          <div class="txn-dot ${t.type}"></div>
          <div class="txn-info">
            <div class="txn-category">${escapeHtml(t.category)}</div>
            ${noteHtml}
          </div>
          <div class="txn-right">
            <div class="txn-amount ${t.type}">${sign}₹${parseFloat(t.amount).toLocaleString('en-IN')}</div>
            <div class="txn-status ${t.status}">${t.status}</div>
          </div>
        </div>`;
    }).join('');
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  // ── Boot ────────────────────────────────────────────────────
  document.addEventListener('DOMContentLoaded', init);
})();
