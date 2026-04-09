import { transactionService } from '../services/transactionService.js';
import {
  sumAmount,
  groupAmountByCategory,
  computeProfit,
  computeBusinessScore,
  formatCurrency,
  formatDateISO,
  getTrailingDateWindow
} from '../utils/calculations.js';
import { escapeHtml } from '../components/ui.js';

(function () {
  const filterDate = document.getElementById('filterDate');
  const filterBusiness = document.getElementById('filterBusiness');
  const valSales = document.getElementById('valSales');
  const valExpenses = document.getElementById('valExpenses');
  const valProfit = document.getElementById('valProfit');
  const countSales = document.getElementById('countSales');
  const countExpenses = document.getElementById('countExpenses');
  const badgeProfit = document.getElementById('badgeProfit');
  const barSales = document.getElementById('barSales');
  const barExpenses = document.getElementById('barExpenses');
  const breakdownList = document.getElementById('breakdownList');
  const pbSales = document.getElementById('pbSales');
  const pbExpenses = document.getElementById('pbExpenses');
  const pbProfit = document.getElementById('pbProfit');
  const pbExpenseCount = document.getElementById('pbExpenseCount');
  const profitExpenseList = document.getElementById('profitExpenseList');
  const topExpDayBtn = document.getElementById('topExpDayBtn');
  const topExpWeekBtn = document.getElementById('topExpWeekBtn');
  const topExpensesList = document.getElementById('topExpensesList');
  const bizScoreValue = document.getElementById('bizScoreValue');
  const bizScoreLabel = document.getElementById('bizScoreLabel');
  const bizScoreNote = document.getElementById('bizScoreNote');
  const txnList = document.getElementById('txnList');
  const emptyState = document.getElementById('emptyState');
  const pillSale = document.getElementById('pillSale');
  const pillExpense = document.getElementById('pillExpense');

  let breakdownType = 'sale';
  let topExpenseRange = 'day';
  let filteredData = { all: [], sales: [], expenses: [] };

  function init() {
    setDefaultDate();
    populateBusinesses();
    bindEvents();
    refresh();
  }

  function setDefaultDate() {
    filterDate.value = formatDateISO(new Date());
  }

  function populateBusinesses() {
    const biz = window.Config.get().businesses;
    filterBusiness.innerHTML = '<option value="all">All Businesses</option>';
    Object.entries(biz).forEach(([id, name]) => {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = name;
      filterBusiness.appendChild(opt);
    });
  }

  function bindEvents() {
    filterDate.addEventListener('change', refresh);
    filterBusiness.addEventListener('change', refresh);
    pillSale.addEventListener('click', () => { breakdownType = 'sale'; updatePills(); renderBreakdown(); });
    pillExpense.addEventListener('click', () => { breakdownType = 'expense'; updatePills(); renderBreakdown(); });
    topExpDayBtn.addEventListener('click', () => { topExpenseRange = 'day'; updateTopToggle(); renderTopExpenses(); });
    topExpWeekBtn.addEventListener('click', () => { topExpenseRange = 'week'; updateTopToggle(); renderTopExpenses(); });
  }

  function updatePills() {
    pillSale.classList.toggle('active', breakdownType === 'sale');
    pillExpense.classList.toggle('active', breakdownType === 'expense');
  }

  function updateTopToggle() {
    topExpDayBtn.classList.toggle('active', topExpenseRange === 'day');
    topExpWeekBtn.classList.toggle('active', topExpenseRange === 'week');
  }

  async function refresh() {
    const all = await transactionService.fetchTransactions();
    const date = filterDate.value;
    const biz = filterBusiness.value;

    const selected = all.filter((t) =>
      t.date === date &&
      (biz === 'all' || t.business_id === biz) &&
      t.status !== 'rejected'
    );
    filteredData = {
      all: selected,
      sales: selected.filter((t) => t.type === 'sale'),
      expenses: selected.filter((t) => t.type === 'expense')
    };

    const totalSales = sumAmount(filteredData.sales);
    const totalExpenses = sumAmount(filteredData.expenses);
    const profit = computeProfit(totalSales, totalExpenses);

    valSales.textContent = formatCurrency(totalSales);
    valExpenses.textContent = formatCurrency(totalExpenses);
    valProfit.textContent = formatCurrency(profit);
    countSales.textContent = `${filteredData.sales.length} transaction${filteredData.sales.length !== 1 ? 's' : ''}`;
    countExpenses.textContent = `${filteredData.expenses.length} transaction${filteredData.expenses.length !== 1 ? 's' : ''}`;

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

    renderBars(totalSales, totalExpenses);
    renderBreakdown();
    renderProfitBreakdown(totalSales, totalExpenses, profit);
    renderTopExpenses();
    renderBusinessScore(totalSales, totalExpenses);
    renderRecent(selected);

    if (window.AlertEngine && document.getElementById('notificationBadge')) {
      const active = window.AlertEngine.scan();
      document.getElementById('notificationBadge').style.display = active.length > 0 ? 'block' : 'none';
    }
  }

  function renderBars(sales, expenses) {
    const max = Math.max(sales, expenses, 1);
    const s = (sales / max) * 100;
    const e = (expenses / max) * 100;
    barSales.style.width = Math.max(s, 8) + '%';
    barExpenses.style.width = Math.max(e, 8) + '%';
    barSales.innerHTML = `<span class="bar-label">Sales</span><span class="bar-amount">${formatCurrency(sales)}</span>`;
    barExpenses.innerHTML = `<span class="bar-label">Expenses</span><span class="bar-amount">${formatCurrency(expenses)}</span>`;
  }

  function renderBreakdown() {
    const source = breakdownType === 'sale' ? filteredData.sales : filteredData.expenses;
    const grouped = groupAmountByCategory(source);
    if (!grouped.length) {
      breakdownList.innerHTML = `<div class="breakdown-empty">No ${breakdownType} to show.</div>`;
      return;
    }
    const maxVal = grouped[0][1];
    breakdownList.innerHTML = grouped.map(([cat, amt]) => {
      const pct = (amt / maxVal) * 100;
      const fillClass = breakdownType === 'sale' ? 'fill-sale' : 'fill-expense';
      return `<div class="breakdown-row">
        <span class="breakdown-name">${escapeHtml(cat)}</span>
        <div class="breakdown-bar-wrap"><div class="breakdown-bar-fill ${fillClass}" style="width:${pct}%"></div></div>
        <span class="breakdown-amount">${formatCurrency(amt)}</span>
      </div>`;
    }).join('');
  }

  function renderProfitBreakdown(totalSales, totalExpenses, profit) {
    pbSales.textContent = formatCurrency(totalSales).replace('-', '');
    pbExpenses.textContent = formatCurrency(totalExpenses).replace('-', '');
    pbProfit.textContent = formatCurrency(profit);
    pbProfit.classList.toggle('positive', profit > 0);
    pbProfit.classList.toggle('negative', profit < 0);

    const grouped = groupAmountByCategory(filteredData.expenses);
    pbExpenseCount.textContent = `${grouped.length} categor${grouped.length === 1 ? 'y' : 'ies'}`;
    if (!grouped.length || totalExpenses <= 0) {
      profitExpenseList.innerHTML = '<div class="profit-empty">No expenses for the selected day.</div>';
      return;
    }
    profitExpenseList.innerHTML = grouped.map(([category, amount]) => {
      const contribution = (amount / totalExpenses) * 100;
      return `<div class="profit-expense-row">
        <div class="profit-expense-top">
          <span class="profit-expense-name">${escapeHtml(category)}</span>
          <span class="profit-expense-meta">${formatCurrency(amount).replace('-', '')} | ${contribution.toFixed(1)}%</span>
        </div>
        <div class="profit-expense-track"><div class="profit-expense-fill" style="width:${Math.max(contribution, 2)}%"></div></div>
      </div>`;
    }).join('');
  }

  function renderTopExpenses() {
    const all = JSON.parse(localStorage.getItem('transactions') || '[]');
    const selectedDate = filterDate.value;
    const selectedBusiness = filterBusiness.value;
    const weekDates = new Set(getTrailingDateWindow(selectedDate, 7));

    const inScope = all.filter((t) => {
      if (t.type !== 'expense' || t.status === 'rejected') return false;
      if (selectedBusiness !== 'all' && t.business_id !== selectedBusiness) return false;
      return topExpenseRange === 'day' ? t.date === selectedDate : weekDates.has(t.date);
    });

    const total = sumAmount(inScope);
    const grouped = groupAmountByCategory(inScope).slice(0, 5);
    if (!grouped.length || total <= 0) {
      topExpensesList.innerHTML = `<div class="top-expenses-empty">No expense data for selected ${topExpenseRange}.</div>`;
      return;
    }

    topExpensesList.innerHTML = grouped.map(([category, amount], idx) => {
      const pct = (amount / total) * 100;
      return `<div class="top-expense-row">
        <span class="top-expense-rank">${idx + 1}</span>
        <span class="top-expense-category">${escapeHtml(category)}</span>
        <div class="top-expense-right">
          <span class="top-expense-amount">${formatCurrency(amount).replace('-', '')}</span>
          <span class="top-expense-share">${pct.toFixed(1)}% of total</span>
        </div>
      </div>`;
    }).join('');
  }

  function renderBusinessScore(totalSales, totalExpenses) {
    const result = computeBusinessScore(totalSales, totalExpenses);
    bizScoreValue.textContent = String(result.score);
    bizScoreLabel.textContent = result.label;
    bizScoreLabel.className = `business-score-label ${result.label.toLowerCase()}`;
    bizScoreNote.textContent = `Margin ${result.profitMargin.toFixed(1)}% | Expense ratio ${result.expenseRatio.toFixed(1)}%`;
  }

  function renderRecent(all) {
    if (!all.length) {
      txnList.innerHTML = '';
      emptyState.classList.add('show');
      return;
    }
    emptyState.classList.remove('show');
    txnList.innerHTML = [...all].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 10).map((t) => {
      const sign = t.type === 'sale' ? '+' : '-';
      const bizName = window.Config.getBizName(t.business_id);
      return `<div class="txn-item">
        <div class="txn-dot ${t.type}"></div>
        <div class="txn-info">
          <div class="txn-category">${escapeHtml(t.category)}</div>
          <div class="txn-note">${escapeHtml(t.note || bizName)}</div>
        </div>
        <div class="txn-right">
          <div class="txn-amount ${t.type}">${sign}₹${parseFloat(t.amount).toLocaleString('en-IN')}</div>
          <div class="txn-status ${t.status}">${t.status}</div>
        </div>
      </div>`;
    }).join('');
  }

  document.addEventListener('DOMContentLoaded', init);
})();
