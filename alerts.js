/**
 * BI + Accounting Control - Alert Engine Global
 * Scans local storage for warning conditions and leak indicators.
 */

window.AlertEngine = (function () {
  const DAY_MS = 86400000;

  function scan() {
    let alerts = [];
    const all = JSON.parse(localStorage.getItem('transactions') || '[]');
    const logs = JSON.parse(localStorage.getItem('audit_logs') || '[]');
    const activeTxns = all.filter((t) => t.status !== 'rejected');

    const today = new Date();
    const todayStr = toDateString(today);

    // 1) High single-transaction anomaly (from validation logs)
    const recentAnomalies = logs.filter((l) =>
      l.action === 'anomaly_flagged' && l.timestamp > Date.now() - (7 * DAY_MS)
    );
    recentAnomalies.forEach((a) => {
      alerts.push({
        id: 'anomaly_' + a.timestamp,
        type: 'anomaly',
        title: 'Anomaly Detected',
        desc: `A highly unusual amount was logged: ${a.meta && a.meta.action ? a.meta.action : 'limit breach'}.`,
        time: new Date(a.timestamp).toLocaleString()
      });
    });

    // Build daily history (today + previous 7 days)
    const previousDays = getPreviousDayStrings(today, 7);
    const todayMetrics = getDayMetrics(activeTxns, todayStr);
    const historyMetrics = previousDays.map((d) => getDayMetrics(activeTxns, d));

    // 2) Leak rule: expense increased > 30% vs average of previous 7 days
    const avgExpense = average(historyMetrics.map((m) => m.expenses));
    if (avgExpense > 0 && todayMetrics.expenses > avgExpense * 1.3) {
      const increasePct = ((todayMetrics.expenses - avgExpense) / avgExpense) * 100;
      alerts.push({
        id: `leak_expense_${todayStr}`,
        type: 'leak',
        title: 'Leak Risk: Expense Surge',
        desc: `Today's expense is ${formatInr(todayMetrics.expenses)}, up ${increasePct.toFixed(1)}% vs 7-day avg ${formatInr(avgExpense)}.`,
        time: 'Today'
      });
    }

    // 3) Leak rule: same expense category repeated too often (today)
    const todayExpenses = activeTxns.filter((t) => t.type === 'expense' && t.date === todayStr);
    const categoryCounts = countBy(todayExpenses, (t) => t.category || 'Uncategorized');
    const topCategory = getTopEntry(categoryCounts);
    if (topCategory) {
      const [categoryName, repeatCount] = topCategory;
      const ratio = todayExpenses.length > 0 ? (repeatCount / todayExpenses.length) : 0;
      if (repeatCount >= 4 && ratio >= 0.5) {
        alerts.push({
          id: `leak_repeat_${todayStr}_${sanitizeId(categoryName)}`,
          type: 'leak',
          title: 'Leak Risk: Repeated Expense Pattern',
          desc: `Category "${categoryName}" repeated ${repeatCount} times today (${(ratio * 100).toFixed(0)}% of expense entries).`,
          time: 'Today'
        });
      }
    }

    // 4) Leak rule: sudden drop in profit (>30%) vs average of previous 7 days
    const avgProfit = average(historyMetrics.map((m) => m.profit));
    if (avgProfit > 0 && todayMetrics.profit < avgProfit * 0.7) {
      const dropPct = ((avgProfit - todayMetrics.profit) / avgProfit) * 100;
      alerts.push({
        id: `leak_profitdrop_${todayStr}`,
        type: 'leak',
        title: 'Leak Risk: Profit Drop',
        desc: `Today's profit is ${formatInr(todayMetrics.profit)}, down ${dropPct.toFixed(1)}% vs 7-day avg ${formatInr(avgProfit)}.`,
        time: 'Today'
      });
    }

    // 5) Existing health rule: low all-time margin
    const allTimeSales = sum(activeTxns.filter((t) => t.type === 'sale').map((t) => parseFloat(t.amount) || 0));
    const allTimeExp = sum(activeTxns.filter((t) => t.type === 'expense').map((t) => parseFloat(t.amount) || 0));
    if (allTimeSales > 0) {
      const margin = ((allTimeSales - allTimeExp) / allTimeSales) * 100;
      if (margin < 15 && margin > -100) {
        alerts.push({
          id: 'margin_warn',
          type: 'margin',
          title: 'Low Margin Warning',
          desc: `Overall profit margin is ${margin.toFixed(1)}%. Target healthy range is above 15%.`,
          time: 'Active'
        });
      }
    }

    // Remove dismissed alerts
    const dismissed = JSON.parse(localStorage.getItem('dismissed_alerts') || '[]');
    alerts = alerts.filter((a) => !dismissed.includes(a.id));

    return alerts;
  }

  function getDayMetrics(txns, dayStr) {
    let sales = 0;
    let expenses = 0;

    txns.forEach((t) => {
      if (t.date !== dayStr) return;
      const amount = parseFloat(t.amount) || 0;
      if (t.type === 'sale') sales += amount;
      if (t.type === 'expense') expenses += amount;
    });

    return { day: dayStr, sales, expenses, profit: sales - expenses };
  }

  function toDateString(d) {
    return d.toISOString().split('T')[0];
  }

  function getPreviousDayStrings(baseDate, count) {
    const days = [];
    for (let i = 1; i <= count; i += 1) {
      const d = new Date(baseDate);
      d.setDate(d.getDate() - i);
      days.push(toDateString(d));
    }
    return days;
  }

  function average(nums) {
    if (!nums.length) return 0;
    return sum(nums) / nums.length;
  }

  function sum(nums) {
    return nums.reduce((acc, n) => acc + n, 0);
  }

  function countBy(arr, selector) {
    const map = {};
    arr.forEach((item) => {
      const key = selector(item);
      map[key] = (map[key] || 0) + 1;
    });
    return map;
  }

  function getTopEntry(map) {
    const entries = Object.entries(map);
    if (!entries.length) return null;
    entries.sort((a, b) => b[1] - a[1]);
    return entries[0];
  }

  function formatInr(amount) {
    const sign = amount < 0 ? '-' : '';
    return `${sign}₹${Math.abs(amount).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
  }

  function sanitizeId(str) {
    return String(str).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  }

  function dismiss(id) {
    const dismissed = JSON.parse(localStorage.getItem('dismissed_alerts') || '[]');
    if (!dismissed.includes(id)) {
      dismissed.push(id);
      localStorage.setItem('dismissed_alerts', JSON.stringify(dismissed));
    }
  }

  function dismissAll() {
    const alerts = scan();
    alerts.forEach((a) => dismiss(a.id));
  }

  return {
    scan,
    dismiss,
    dismissAll
  };
})();
