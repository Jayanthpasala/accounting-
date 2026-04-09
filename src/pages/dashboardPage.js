import { dashboardService } from '../services/dashboardService.js';
import { insightsService } from '../services/insightsService.js';
import { alertService } from '../services/alertService.js';
import { formatCurrency, formatDateISO } from '../utils/calculations.js';
import { escapeHtml } from '../components/ui.js';

(function () {
  const filterBusiness = document.getElementById('filterBusiness');
  const filterDate = document.getElementById('filterDate');
  const userProfileName = document.getElementById('userProfileName');

  const valSales = document.getElementById('valSales');
  const valExpenses = document.getElementById('valExpenses');
  const valProfit = document.getElementById('valProfit');
  const countSales = document.getElementById('countSales');
  const countExpenses = document.getElementById('countExpenses');
  const badgeProfit = document.getElementById('badgeProfit');
  const healthScoreValue = document.getElementById('healthScoreValue');
  const healthScoreLabel = document.getElementById('healthScoreLabel');
  const healthScoreNote = document.getElementById('healthScoreNote');

  const expenseChartList = document.getElementById('expenseChartList');
  const profitTrendChart = document.getElementById('profitTrendChart');
  const topExpDayBtn = document.getElementById('topExpDayBtn');
  const topExpWeekBtn = document.getElementById('topExpWeekBtn');
  const topExpensesList = document.getElementById('topExpensesList');
  const insightsList = document.getElementById('insightsList');
  const smartAlertsList = document.getElementById('smartAlertsList');
  const comparisonTableBody = document.getElementById('comparisonTableBody');
  const comparisonEmptyState = document.getElementById('comparisonEmptyState');

  const txnTableBody = document.getElementById('txnTableBody');
  const txnEmptyState = document.getElementById('txnEmptyState');

  let topExpenseRange = 'day';

  function init() {
    setDefaultDate();
    populateBusinesses();
    setProfileName();
    bindEvents();
    refresh();
  }

  function setDefaultDate() {
    filterDate.value = formatDateISO(new Date());
  }

  function setProfileName() {
    const user = window.CurrentUser || {};
    const name = user.username || user.email || user.role || 'User';
    userProfileName.textContent = name;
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
    filterBusiness.addEventListener('change', refresh);
    filterDate.addEventListener('change', refresh);
    topExpDayBtn.addEventListener('click', () => {
      topExpenseRange = 'day';
      updateRangeButtons();
      refresh();
    });
    topExpWeekBtn.addEventListener('click', () => {
      topExpenseRange = 'week';
      updateRangeButtons();
      refresh();
    });
  }

  function updateRangeButtons() {
    topExpDayBtn.classList.toggle('active', topExpenseRange === 'day');
    topExpWeekBtn.classList.toggle('active', topExpenseRange === 'week');
  }

  async function refresh() {
    const date = filterDate.value;
    const businessId = filterBusiness.value;

    const businessMap = window.Config.get().businesses || {};
    const businessIds = Object.keys(businessMap);

    const [dailySummary, topExpenses, trend, insights, health, comparison, alertResult] = await Promise.all([
      dashboardService.getDailySummary(date, businessId),
      dashboardService.getTopExpenses(date, businessId, topExpenseRange),
      dashboardService.getProfitTrend(date, businessId, 7),
      insightsService.generateInsights(date, businessId),
      dashboardService.getBusinessHealth(date, businessId, 7),
      dashboardService.getBusinessComparison(date, businessIds, 7),
      alertService.generateAlerts(date, businessId)
    ]);

    renderKpis(dailySummary);
    renderExpenseChart(dailySummary.profitExpenseRows);
    renderProfitTrend(trend);
    renderTopExpenses(topExpenses);
    renderInsights(insights);
    renderSmartAlerts(alertResult);
    renderBusinessHealth(health);
    renderBusinessComparison(comparison);
    renderTransactionsTable(dailySummary.recentTransactions);

    if (window.AlertEngine && document.getElementById('notificationBadge')) {
      const active = window.AlertEngine.scan();
      document.getElementById('notificationBadge').style.display = active.length > 0 ? 'block' : 'none';
    }
  }

  function renderKpis(summary) {
    valSales.textContent = formatCurrency(summary.totalSales);
    valExpenses.textContent = formatCurrency(summary.totalExpenses);
    valProfit.textContent = formatCurrency(summary.profit);

    countSales.textContent = `${summary.salesCount} transactions`;
    countExpenses.textContent = `${summary.expenseCount} transactions`;

    badgeProfit.textContent = summary.badge.text;
    badgeProfit.className = `status-badge ${summary.badge.tone}`;
  }

  function renderExpenseChart(rows) {
    if (!rows.length) {
      expenseChartList.innerHTML = '<p class="chart-empty">No expense data for selected date.</p>';
      return;
    }

    expenseChartList.innerHTML = rows.map((row) => {
      return `<div class="expense-row">
        <span class="expense-cat">${escapeHtml(row.category)}</span>
        <div class="expense-track">
          <div class="expense-fill" style="width:${row.widthPct}%"></div>
        </div>
        <span class="expense-amt">${formatCurrency(row.amount)}</span>
      </div>`;
    }).join('');
  }

  function renderProfitTrend(trend) {
    if (!trend.points.length) {
      profitTrendChart.innerHTML = '<p class="chart-empty">No trend data available.</p>';
      return;
    }

    profitTrendChart.innerHTML = trend.points.map((point) => {
      return `<div class="trend-bar-wrap">
        <span class="trend-profit">${formatCurrency(point.profit)}</span>
        <div class="trend-bar ${point.tone}" style="height:${point.heightPct}%"></div>
        <span class="trend-label">${point.label}</span>
      </div>`;
    }).join('');
  }

  function renderTopExpenses(topExpenses) {
    if (!topExpenses.rows.length) {
      topExpensesList.innerHTML = '<p class="chart-empty">No top expense records for this range.</p>';
      return;
    }

    topExpensesList.innerHTML = topExpenses.rows.map((row) => {
      return `<div class="top-expense-row">
        <div class="top-left">
          <span class="top-cat">${escapeHtml(row.category)}</span>
          <span class="top-share">${row.shareLabel}</span>
        </div>
        <span class="top-amt">${formatCurrency(row.amount)}</span>
      </div>`;
    }).join('');
  }

  function renderInsights(insights) {
    const dailyItems = (insights.daily && insights.daily.messages) || [];
    const weeklyItems = (insights.weekly && insights.weekly.messages) || [];
    const rows = [
      ...dailyItems.map((msg) => ({ label: 'Daily', msg })),
      ...weeklyItems.map((msg) => ({ label: 'Weekly', msg }))
    ];

    if (!rows.length) {
      insightsList.innerHTML = '<p class="chart-empty">No insights available yet.</p>';
      return;
    }

    insightsList.innerHTML = rows.map((row) => {
      return `<div class="insight-item">
        <span class="insight-label">${escapeHtml(row.label)}</span>
        <p class="insight-msg">${escapeHtml(row.msg)}</p>
      </div>`;
    }).join('');
  }

  function renderBusinessHealth(health) {
    healthScoreValue.textContent = String(health.score);
    healthScoreLabel.textContent = health.label;
    healthScoreLabel.className = `health-label ${health.tone}`;
    healthScoreNote.textContent = `Margin ${health.profitMargin.toFixed(1)}% | Expense ratio ${health.expenseRatio.toFixed(1)}% | Consistency ${health.consistency.toFixed(0)}%`;
  }

  function renderSmartAlerts(alertResult) {
    const alerts = (alertResult && alertResult.alerts) || [];
    if (!alerts.length) {
      smartAlertsList.innerHTML = '<p class="chart-empty">No critical alerts right now.</p>';
      return;
    }

    smartAlertsList.innerHTML = alerts.map((a) => {
      return `<div class="alert-item ${escapeHtml(a.severity)}">
        <div class="alert-head">
          <span class="alert-title">${escapeHtml(a.title)}</span>
          <span class="alert-severity">${escapeHtml(a.severity)}</span>
        </div>
        <p class="alert-message">${escapeHtml(a.message)}</p>
      </div>`;
    }).join('');
  }

  function renderBusinessComparison(comparison) {
    const rows = (comparison && comparison.rows) || [];
    if (!rows.length) {
      comparisonTableBody.innerHTML = '';
      comparisonEmptyState.classList.add('show');
      return;
    }

    comparisonEmptyState.classList.remove('show');
    comparisonTableBody.innerHTML = rows.map((row) => {
      const bizName = window.Config.getBizName(row.businessId);
      const isBest = row.businessId === comparison.bestBusinessId;
      return `<tr>
        <td>
          <span class="compare-biz">
            <span class="best-dot ${isBest ? 'best' : ''}"></span>
            <span>${escapeHtml(bizName)}</span>
            ${isBest ? '<span class="best-tag">Best</span>' : ''}
          </span>
        </td>
        <td>${formatCurrency(row.profit)}</td>
        <td>${row.expenseRatio.toFixed(1)}%</td>
        <td>${escapeHtml(row.healthLabel)}</td>
        <td><span class="perf-badge">${row.performance}</span></td>
      </tr>`;
    }).join('');
  }

  function renderTransactionsTable(transactions) {
    if (!transactions.length) {
      txnTableBody.innerHTML = '';
      txnEmptyState.classList.add('show');
      return;
    }

    txnEmptyState.classList.remove('show');
    txnTableBody.innerHTML = transactions.map((t) => {
      const bizName = window.Config.getBizName(t.businessId || t.business_id);
      return `<tr>
        <td>${escapeHtml(t.date || '-')}</td>
        <td>${escapeHtml(bizName || '-')}</td>
        <td>${escapeHtml(t.category || '-')}</td>
        <td><span class="txn-type ${escapeHtml(t.type || '')}">${escapeHtml(t.type || '-')}</span></td>
        <td>${formatCurrency(Number(t.amount) || 0)}</td>
        <td><span class="txn-status ${escapeHtml(t.status || '')}">${escapeHtml(t.status || '-')}</span></td>
      </tr>`;
    }).join('');
  }

  document.addEventListener('DOMContentLoaded', init);
})();
