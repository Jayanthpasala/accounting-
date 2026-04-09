import { transactionService } from './transactionService.js';
import { getTrailingDateWindow } from '../utils/calculations.js';

const ALERT_CACHE_KEY = 'smart_alerts_cache_v1';

function dayBefore(dateStr) {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
}

function sumAmount(items) {
  return items.reduce((acc, t) => acc + (Number(t.amount) || 0), 0);
}

function toPct(current, baseline) {
  if (!Number.isFinite(current) || !Number.isFinite(baseline) || baseline === 0) return null;
  return ((current - baseline) / Math.abs(baseline)) * 100;
}

function severityByChange(pct, thresholds) {
  if (pct >= thresholds.high) return 'high';
  if (pct >= thresholds.medium) return 'medium';
  return 'low';
}

function readCache() {
  try {
    return JSON.parse(localStorage.getItem(ALERT_CACHE_KEY) || '{}');
  } catch (_) {
    return {};
  }
}

function writeCache(value) {
  try {
    localStorage.setItem(ALERT_CACHE_KEY, JSON.stringify(value));
  } catch (_) {}
}

function cacheId(date, businessId) {
  return `${date || ''}::${businessId || 'all'}`;
}

function humanLevel(level) {
  if (level === 'high') return 'High';
  if (level === 'medium') return 'Medium';
  return 'Low';
}

export const alertService = {
  async generateAlerts(date, businessId = 'all') {
    const all = (await transactionService.getTransactions({ businessId })).filter((t) => t.status !== 'rejected');
    const today = all.filter((t) => t.date === date);
    const yesterday = all.filter((t) => t.date === dayBefore(date));

    const alerts = [];

    // Profit drop alert
    const profitToday = sumAmount(today.filter((t) => t.type === 'sale')) - sumAmount(today.filter((t) => t.type === 'expense'));
    const profitYesterday = sumAmount(yesterday.filter((t) => t.type === 'sale')) - sumAmount(yesterday.filter((t) => t.type === 'expense'));
    const profitDropPct = toPct(profitYesterday - profitToday, Math.abs(profitYesterday));
    if (profitYesterday > 0 && profitToday < profitYesterday && profitDropPct !== null && profitDropPct >= 10) {
      const severity = severityByChange(profitDropPct, { medium: 20, high: 35 });
      alerts.push({
        id: `profit_drop_${date}_${businessId}`,
        type: 'profit_drop',
        severity,
        title: `${humanLevel(severity)} Profit Drop`,
        message: `Profit dropped ${Math.round(profitDropPct)}% vs yesterday.`
      });
    }

    // High expense alert
    const historyDays = getTrailingDateWindow(date, 8).slice(1);
    const historyAvgExpense = historyDays.length
      ? historyDays.reduce((acc, d) => {
          const dayExpense = sumAmount(all.filter((t) => t.date === d && t.type === 'expense'));
          return acc + dayExpense;
        }, 0) / historyDays.length
      : 0;
    const expenseToday = sumAmount(today.filter((t) => t.type === 'expense'));
    const expenseRisePct = toPct(expenseToday, historyAvgExpense);
    if (historyAvgExpense > 0 && expenseRisePct !== null && expenseRisePct >= 20) {
      const severity = severityByChange(expenseRisePct, { medium: 40, high: 70 });
      alerts.push({
        id: `high_expense_${date}_${businessId}`,
        type: 'high_expense',
        severity,
        title: `${humanLevel(severity)} Expense Spike`,
        message: `Expenses are ${Math.round(expenseRisePct)}% above recent average.`
      });
    }

    // Unusual transaction alert
    const lookback = getTrailingDateWindow(date, 30).slice(1);
    const baselineTxns = all.filter((t) => lookback.includes(t.date));
    const avgByType = {
      sale: averageAmount(baselineTxns.filter((t) => t.type === 'sale')),
      expense: averageAmount(baselineTxns.filter((t) => t.type === 'expense'))
    };

    const unusual = today
      .map((t) => {
        const avg = avgByType[t.type] || 0;
        const amount = Number(t.amount) || 0;
        if (avg <= 0 || amount <= avg * 2) return null;
        const multiple = amount / avg;
        const severity = multiple >= 4 ? 'high' : multiple >= 3 ? 'medium' : 'low';
        return {
          txn: t,
          multiple,
          severity
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.multiple - a.multiple);

    if (unusual.length) {
      const top = unusual[0];
      alerts.push({
        id: `unusual_txn_${date}_${businessId}`,
        type: 'unusual_transaction',
        severity: top.severity,
        title: `${humanLevel(top.severity)} Unusual Transaction`,
        message: `${top.txn.category || 'Transaction'} is ${top.multiple.toFixed(1)}x above typical ${top.txn.type} amount.`
      });
    }

    const result = {
      date,
      businessId,
      generatedAt: new Date().toISOString(),
      alerts: alerts.sort((a, b) => severityRank(b.severity) - severityRank(a.severity))
    };

    const cache = readCache();
    cache[cacheId(date, businessId)] = result;
    writeCache(cache);
    return result;
  }
};

function averageAmount(items) {
  if (!items.length) return 0;
  return sumAmount(items) / items.length;
}

function severityRank(level) {
  if (level === 'high') return 3;
  if (level === 'medium') return 2;
  return 1;
}
