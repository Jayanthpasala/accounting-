import { transactionService } from './transactionService.js';
import {
  sumAmount,
  groupAmountByCategory,
  computeProfit,
  computeBusinessScore,
  computeBusinessHealth,
  getTrailingDateWindow
} from '../utils/calculations.js';

function notRejected(txn) {
  return txn.status !== 'rejected';
}

function toCategoryRows(grouped, totalForShare = 0) {
  const max = grouped.length ? grouped[0][1] : 0;
  return grouped.map(([category, amount]) => {
    const sharePct = totalForShare > 0 ? (amount / totalForShare) * 100 : 0;
    const widthPct = max > 0 ? (amount / max) * 100 : 0;
    return {
      category,
      amount,
      sharePct,
      sharePctText: sharePct.toFixed(1),
      widthPct
    };
  });
}

function toBars(totalSales, totalExpenses) {
  const max = Math.max(totalSales, totalExpenses, 1);
  return {
    salesWidthPct: (totalSales / max) * 100,
    expensesWidthPct: (totalExpenses / max) * 100,
    salesWidthDisplayPct: Math.max((totalSales / max) * 100, 8),
    expensesWidthDisplayPct: Math.max((totalExpenses / max) * 100, 8)
  };
}

function toProfitBadge(profit) {
  if (profit > 0) return { text: 'Up Profit', tone: 'positive' };
  if (profit < 0) return { text: 'Down Loss', tone: 'negative' };
  return { text: 'Break-even', tone: 'neutral' };
}

function sortByCreatedDesc(transactions) {
  return [...transactions].sort(
    (a, b) => new Date(b.createdAt || b.created_at || 0) - new Date(a.createdAt || a.created_at || 0)
  );
}

export const dashboardService = {
  calculateProfit(transactions) {
    const safe = Array.isArray(transactions) ? transactions : [];
    const salesTransactions = safe.filter((t) => t.type === 'sale');
    const expenseTransactions = safe.filter((t) => t.type === 'expense');
    const totalSales = sumAmount(salesTransactions);
    const totalExpenses = sumAmount(expenseTransactions);
    const profit = computeProfit(totalSales, totalExpenses);

    return {
      transactions: safe,
      salesTransactions,
      expenseTransactions,
      totalSales,
      totalExpenses,
      profit,
      salesCount: salesTransactions.length,
      expenseCount: expenseTransactions.length
    };
  },

  async getDailySummary(date, businessId = 'all') {
    const all = await transactionService.getTransactions({ date, businessId });
    const scoped = all.filter(notRejected);
    const base = this.calculateProfit(scoped);
    const groupedSales = groupAmountByCategory(base.salesTransactions);
    const groupedExpenses = groupAmountByCategory(base.expenseTransactions);

    return {
      ...base,
      date,
      businessId,
      bars: toBars(base.totalSales, base.totalExpenses),
      badge: toProfitBadge(base.profit),
      breakdown: {
        sale: toCategoryRows(groupedSales),
        expense: toCategoryRows(groupedExpenses)
      },
      profitExpenseRows: toCategoryRows(groupedExpenses, base.totalExpenses).map((row) => ({
        ...row,
        fillWidthPct: Math.max(row.sharePct, 2)
      })),
      expenseCategoryCount: groupedExpenses.length,
      recentTransactions: sortByCreatedDesc(scoped).slice(0, 10)
    };
  },

  async getBusinessSummary(businessId) {
    const txns = await transactionService.getTransactions({ businessId });
    const scoped = txns.filter(notRejected);
    const base = this.calculateProfit(scoped);
    const score = computeBusinessScore(base.totalSales, base.totalExpenses);

    return {
      businessId,
      ...base,
      score
    };
  },

  async getTopExpenses(date, businessId = 'all', range = 'day') {
    const txns = await transactionService.getTransactions({ businessId });
    const weekDates = new Set(getTrailingDateWindow(date, 7));
    const scoped = txns.filter((t) => {
      if (t.type !== 'expense' || t.status === 'rejected') return false;
      if (range === 'day') return t.date === date;
      return weekDates.has(t.date);
    });

    const total = sumAmount(scoped);
    const rows = toCategoryRows(groupAmountByCategory(scoped).slice(0, 5), total).map((row) => ({
      ...row,
      shareLabel: `${row.sharePctText}% of total`
    }));

    return {
      range,
      total,
      rows
    };
  },

  async getProfitTrend(date, businessId = 'all', days = 7) {
    const txns = await transactionService.getTransactions({ businessId });
    const dateWindow = getTrailingDateWindow(date, days).reverse();

    const points = dateWindow.map((day) => {
      const daily = txns.filter((t) => t.date === day && t.status !== 'rejected');
      const totals = this.calculateProfit(daily);
      return {
        date: day,
        label: day.slice(5),
        profit: totals.profit
      };
    });

    const maxAbsProfit = Math.max(1, ...points.map((p) => Math.abs(p.profit)));
    const normalizedPoints = points.map((point) => ({
      ...point,
      heightPct: Math.max((Math.abs(point.profit) / maxAbsProfit) * 100, 8),
      tone: point.profit >= 0 ? 'positive' : 'negative'
    }));

    return {
      maxAbsProfit,
      points: normalizedPoints
    };
  },

  async getBusinessHealth(date, businessId = 'all', days = 7) {
    const [daily, trend] = await Promise.all([
      this.getDailySummary(date, businessId),
      this.getProfitTrend(date, businessId, days)
    ]);
    const series = trend.points.map((p) => p.profit);
    return computeBusinessHealth(daily.totalSales, daily.totalExpenses, series);
  },

  async getBusinessComparison(date, businessIds = [], days = 7) {
    const ids = Array.isArray(businessIds) ? businessIds.filter(Boolean) : [];
    if (!ids.length) {
      return { rows: [], bestBusinessId: null };
    }

    const snapshots = await Promise.all(ids.map(async (id) => {
      const [daily, health] = await Promise.all([
        this.getDailySummary(date, id),
        this.getBusinessHealth(date, id, days)
      ]);
      const expenseRatio = daily.totalSales > 0 ? (daily.totalExpenses / daily.totalSales) * 100 : 0;
      return {
        businessId: id,
        profit: daily.profit,
        expenseRatio,
        healthScore: health.score,
        healthLabel: health.label
      };
    }));

    const profits = snapshots.map((s) => s.profit);
    const minProfit = Math.min(...profits);
    const maxProfit = Math.max(...profits);

    const rows = snapshots.map((row) => {
      const profitNormalized = maxProfit === minProfit
        ? 50
        : ((row.profit - minProfit) / (maxProfit - minProfit)) * 100;
      const performance = Math.round((row.healthScore * 0.7) + (profitNormalized * 0.3));
      return {
        ...row,
        performance
      };
    });

    const best = [...rows].sort((a, b) => b.performance - a.performance)[0] || null;
    return {
      rows: rows.sort((a, b) => b.performance - a.performance),
      bestBusinessId: best ? best.businessId : null
    };
  }
};
