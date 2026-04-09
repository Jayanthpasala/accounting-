import { transactionService } from './transactionService.js';
import { getTrailingDateWindow } from '../utils/calculations.js';

const INSIGHTS_CACHE_KEY = 'insights_cache_v1';

function toDateOnly(dateStr) {
  return String(dateStr || '').slice(0, 10);
}

function dayBefore(dateStr) {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() - 1);
  return toDateOnly(d.toISOString());
}

function asPercentChange(current, previous) {
  if (!Number.isFinite(current) || !Number.isFinite(previous)) return null;
  if (previous === 0) {
    if (current === 0) return 0;
    return 100;
  }
  return ((current - previous) / Math.abs(previous)) * 100;
}

function sumAmount(items) {
  return items.reduce((acc, t) => acc + (Number(t.amount) || 0), 0);
}

function isNotRejected(t) {
  return t.status !== 'rejected';
}

function filterByDate(transactions, date) {
  return transactions.filter((t) => toDateOnly(t.date) === toDateOnly(date));
}

function toExpenseGroups(expenses) {
  const map = {};
  expenses.forEach((e) => {
    const key = e.category || 'Uncategorized';
    map[key] = (map[key] || 0) + (Number(e.amount) || 0);
  });
  return Object.entries(map)
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount);
}

function trendWord(deltaPct) {
  return deltaPct >= 0 ? 'up' : 'down';
}

function safePctText(value) {
  const n = Number(value) || 0;
  return `${Math.abs(n).toFixed(0)}%`;
}

function cacheKey(date, businessId) {
  return `${toDateOnly(date)}::${businessId || 'all'}`;
}

function readCache() {
  try {
    return JSON.parse(localStorage.getItem(INSIGHTS_CACHE_KEY) || '{}');
  } catch (_) {
    return {};
  }
}

function writeCache(data) {
  try {
    localStorage.setItem(INSIGHTS_CACHE_KEY, JSON.stringify(data));
  } catch (_) {}
}

async function getScopedTransactions(businessId) {
  const txns = await transactionService.getTransactions({ businessId });
  return txns.filter(isNotRejected);
}

function buildDailyInsights(transactions, date) {
  const today = filterByDate(transactions, date);
  const yesterdayDate = dayBefore(date);
  const yesterday = filterByDate(transactions, yesterdayDate);

  const salesToday = sumAmount(today.filter((t) => t.type === 'sale'));
  const expToday = sumAmount(today.filter((t) => t.type === 'expense'));
  const profitToday = salesToday - expToday;

  const salesY = sumAmount(yesterday.filter((t) => t.type === 'sale'));
  const expY = sumAmount(yesterday.filter((t) => t.type === 'expense'));
  const profitY = salesY - expY;

  const profitDeltaPct = asPercentChange(profitToday, profitY);
  const expenseDeltaPct = asPercentChange(expToday, expY);
  const topExpense = toExpenseGroups(today.filter((t) => t.type === 'expense'))[0] || null;

  const messages = [];
  if (profitDeltaPct !== null) {
    if (profitDeltaPct < -1) {
      messages.push(`Profit dropped ${safePctText(profitDeltaPct)} vs yesterday.`);
    } else if (profitDeltaPct > 1) {
      messages.push(`Profit improved ${safePctText(profitDeltaPct)} vs yesterday.`);
    } else {
      messages.push('Profit is nearly flat vs yesterday.');
    }
  }

  if (expenseDeltaPct !== null && expenseDeltaPct > 20) {
    messages.push(`Expense spike detected: expenses are up ${safePctText(expenseDeltaPct)} vs yesterday.`);
  }

  if (topExpense) {
    messages.push(`Top expense category today is ${topExpense.category} (${Math.round(topExpense.amount)}).`);
  } else {
    messages.push('No expense categories found for today.');
  }

  return {
    profitToday,
    profitYesterday: profitY,
    expenseToday: expToday,
    expenseYesterday: expY,
    topExpenseCategory: topExpense ? topExpense.category : null,
    topExpenseAmount: topExpense ? topExpense.amount : 0,
    messages
  };
}

function buildWeeklyInsights(transactions, date) {
  const thisWeekDays = getTrailingDateWindow(date, 7);
  const previousWeekDays = getTrailingDateWindow(dayBefore(thisWeekDays[thisWeekDays.length - 1]), 7);

  const thisWeekSet = new Set(thisWeekDays);
  const prevWeekSet = new Set(previousWeekDays);

  const thisWeekTxns = transactions.filter((t) => thisWeekSet.has(toDateOnly(t.date)));
  const prevWeekTxns = transactions.filter((t) => prevWeekSet.has(toDateOnly(t.date)));

  const thisWeekSales = sumAmount(thisWeekTxns.filter((t) => t.type === 'sale'));
  const thisWeekExpenses = sumAmount(thisWeekTxns.filter((t) => t.type === 'expense'));
  const prevWeekSales = sumAmount(prevWeekTxns.filter((t) => t.type === 'sale'));
  const prevWeekExpenses = sumAmount(prevWeekTxns.filter((t) => t.type === 'expense'));

  const thisWeekProfit = thisWeekSales - thisWeekExpenses;
  const prevWeekProfit = prevWeekSales - prevWeekExpenses;
  const weeklyProfitDelta = asPercentChange(thisWeekProfit, prevWeekProfit);

  const categoryByDay = {};
  thisWeekTxns
    .filter((t) => t.type === 'expense')
    .forEach((t) => {
      const cat = t.category || 'Uncategorized';
      if (!categoryByDay[cat]) categoryByDay[cat] = new Set();
      categoryByDay[cat].add(toDateOnly(t.date));
    });

  const expenseGroups = toExpenseGroups(thisWeekTxns.filter((t) => t.type === 'expense'));
  const prevExpenseGroups = toExpenseGroups(prevWeekTxns.filter((t) => t.type === 'expense'));
  const prevExpenseMap = {};
  prevExpenseGroups.forEach((g) => { prevExpenseMap[g.category] = g.amount; });
  const totalWeeklyExpense = Math.max(1, thisWeekExpenses);
  const consistentHigh = expenseGroups
    .filter((g) => {
      const dayCount = categoryByDay[g.category] ? categoryByDay[g.category].size : 0;
      const share = (g.amount / totalWeeklyExpense) * 100;
      return dayCount >= 3 && share >= 20;
    })
    .slice(0, 3)
    .map((g) => g.category);

  const messages = [];
  if (weeklyProfitDelta !== null) {
    messages.push(`Weekly profit trend is ${trendWord(weeklyProfitDelta)} by ${safePctText(weeklyProfitDelta)} vs last week.`);
  }
  if (consistentHigh.length) {
    messages.push(`Consistently high expense categories: ${consistentHigh.join(', ')}.`);
  } else {
    messages.push('No consistently high expense category this week.');
  }

  const categoryIncrease = expenseGroups
    .map((g) => {
      const prev = prevExpenseMap[g.category] || 0;
      return {
        category: g.category,
        deltaPct: asPercentChange(g.amount, prev)
      };
    })
    .filter((r) => r.deltaPct !== null && r.deltaPct > 20)
    .sort((a, b) => b.deltaPct - a.deltaPct)[0];

  if (categoryIncrease) {
    messages.push(`${categoryIncrease.category} cost increased ${safePctText(categoryIncrease.deltaPct)} this week.`);
  }

  return {
    thisWeekProfit,
    previousWeekProfit: prevWeekProfit,
    weeklyProfitDeltaPct: weeklyProfitDelta,
    consistentHighExpenseCategories: consistentHigh,
    messages
  };
}

export const insightsService = {
  async generateInsights(date, businessId = 'all') {
    const scoped = await getScopedTransactions(businessId);
    const daily = buildDailyInsights(scoped, date);
    const weekly = buildWeeklyInsights(scoped, date);

    const insight = {
      date: toDateOnly(date),
      businessId,
      generatedAt: new Date().toISOString(),
      daily,
      weekly,
      messages: [...daily.messages, ...weekly.messages]
    };

    const cache = readCache();
    cache[cacheKey(date, businessId)] = insight;
    writeCache(cache);
    return insight;
  },

  getCachedInsights(date, businessId = 'all') {
    const cache = readCache();
    return cache[cacheKey(date, businessId)] || null;
  }
};
