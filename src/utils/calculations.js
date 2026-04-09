export function sumAmount(arr) {
  return arr.reduce((acc, t) => acc + (parseFloat(t.amount) || 0), 0);
}

export function groupAmountByCategory(arr) {
  const map = {};
  arr.forEach((t) => {
    const category = t.category || 'Uncategorized';
    map[category] = (map[category] || 0) + (parseFloat(t.amount) || 0);
  });
  return Object.entries(map).sort((a, b) => b[1] - a[1]);
}

export function computeProfit(totalSales, totalExpenses) {
  return totalSales - totalExpenses;
}

export function computeBusinessScore(totalSales, totalExpenses) {
  const profit = computeProfit(totalSales, totalExpenses);
  const profitMargin = totalSales > 0 ? (profit / totalSales) * 100 : -100;
  const expenseRatio = totalSales > 0 ? (totalExpenses / totalSales) * 100 : 200;

  const marginScore = clamp(((profitMargin + 20) / 50) * 100, 0, 100);
  const expenseScore = clamp(((120 - expenseRatio) / 70) * 100, 0, 100);
  const score = Math.round((marginScore * 0.6) + (expenseScore * 0.4));

  let label = 'Poor';
  if (score >= 70) label = 'Good';
  else if (score >= 45) label = 'Average';

  return { score, label, profitMargin, expenseRatio };
}

export function computeBusinessHealth(totalSales, totalExpenses, profitSeries = []) {
  const profit = computeProfit(totalSales, totalExpenses);
  const profitMargin = totalSales > 0 ? (profit / totalSales) * 100 : -100;
  const expenseRatio = totalSales > 0 ? (totalExpenses / totalSales) * 100 : 200;

  const marginScore = clamp(((profitMargin + 20) / 50) * 100, 0, 100);
  const expenseScore = clamp(((120 - expenseRatio) / 70) * 100, 0, 100);
  const consistencyScore = computeConsistencyScore(profitSeries);
  const score = Math.round((marginScore * 0.45) + (expenseScore * 0.35) + (consistencyScore * 0.2));

  let label = 'Poor';
  if (score >= 70) label = 'Good';
  else if (score >= 45) label = 'Average';

  return {
    score,
    label,
    tone: label.toLowerCase(),
    profitMargin,
    expenseRatio,
    consistency: consistencyScore
  };
}

export function formatCurrency(n) {
  const abs = Math.abs(n);
  const formatted = abs.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  return (n < 0 ? '-₹' : '₹') + formatted;
}

export function formatDateISO(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function getTrailingDateWindow(dateStr, days) {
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

function computeConsistencyScore(series) {
  const values = (Array.isArray(series) ? series : []).map((n) => Number(n) || 0);
  if (!values.length) return 50;

  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((acc, v) => acc + ((v - mean) ** 2), 0) / values.length;
  const stdDev = Math.sqrt(variance);
  const baseline = Math.abs(mean) + 1;
  const volatilityRatio = stdDev / baseline;

  return clamp(100 - (volatilityRatio * 60), 0, 100);
}
