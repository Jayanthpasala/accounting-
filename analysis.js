/**
 * BI + Accounting Control — Category Analysis
 * Calculates grouped totals, percentages, and renders CSS Donut Chart.
 */

(function () {
  'use strict';

  // ── Colors mapped to root variables ─────────────────────────
  const CHART_COLORS = [
    'var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)',
    'var(--chart-6)', 'var(--chart-7)', 'var(--chart-8)', 'var(--chart-9)', 'var(--chart-10)'
  ];

  // ── DOM ─────────────────────────────────────────────────────
  const typeExpense    = document.getElementById('typeExpense');
  const typeSale       = document.getElementById('typeSale');
  const filterBusiness = document.getElementById('filterBusiness');
  const totalLabel     = document.getElementById('totalLabel');
  const totalAmount    = document.getElementById('totalAmount');
  const chartContainer = document.getElementById('chartContainer');
  const categoryList   = document.getElementById('categoryList');
  const emptyState     = document.getElementById('emptyState');

  let activeType = 'expense';

  // ── Init ────────────────────────────────────────────────────
  function init() {
    populateBusinesses();
    bindFilters();
    refresh();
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

  function bindFilters() {
    typeExpense.addEventListener('click', () => { activeType = 'expense'; updateSegmentUI(); refresh(); });
    typeSale.addEventListener('click',    () => { activeType = 'sale';    updateSegmentUI(); refresh(); });
    filterBusiness.addEventListener('change', refresh);
  }

  function updateSegmentUI() {
    typeExpense.classList.toggle('active', activeType === 'expense');
    typeSale.classList.toggle('active',    activeType === 'sale');
    
    totalLabel.textContent = `Total ${activeType === 'sale' ? 'Sales' : 'Expenses'}`;
  }

  // ── Data Layer ──────────────────────────────────────────────
  function getGroupedData() {
    const all = JSON.parse(localStorage.getItem('transactions') || '[]');
    const biz = filterBusiness.value;

    // Filter valid transactions
    const filtered = all.filter(t => {
      // Exclude rejected
      if (t.status === 'rejected') return false; 
      
      const matchType = t.type === activeType;
      const matchBiz  = biz === 'all' || t.business_id === biz;
      
      return matchType && matchBiz;
    });

    // Group and sum
    let total = 0;
    const map = {};
    filtered.forEach(t => {
      const amt = parseFloat(t.amount) || 0;
      if (!map[t.category]) map[t.category] = 0;
      map[t.category] += amt;
      total += amt;
    });

    // Convert to array, sort, calculate %, assign colors
    let sorted = Object.entries(map)
      .map(([name, amount]) => ({
        name,
        amount,
        pct: total > 0 ? (amount / total) * 100 : 0
      }))
      .sort((a, b) => b.amount - a.amount);

    // If more than 10 categories, group the rest into 'Other'
    if (sorted.length > 10) {
      const top9 = sorted.slice(0, 9);
      const rest = sorted.slice(9);
      const otherAmount = rest.reduce((sum, item) => sum + item.amount, 0);
      const otherPct = (otherAmount / total) * 100;
      top9.push({ name: 'Other Categories', amount: otherAmount, pct: otherPct });
      sorted = top9;
    }

    // Assign consistent colors by rank
    sorted.forEach((item, i) => {
      item.color = CHART_COLORS[i % CHART_COLORS.length];
    });

    return { total, categories: sorted };
  }

  // ── Render ──────────────────────────────────────────────────
  function refresh() {
    const { total, categories } = getGroupedData();

    // 1. Update Total Card
    totalAmount.textContent = '₹' + total.toLocaleString('en-IN');
    if (total === 0) {
      totalAmount.style.color = 'var(--text-dim)';
    } else {
      totalAmount.style.color = activeType === 'sale' ? 'var(--sale)' : 'var(--expense)';
    }

    // 2. Handle Empty State
    if (categories.length === 0) {
      chartContainer.innerHTML = '';
      categoryList.innerHTML = '';
      emptyState.classList.add('show');
      return;
    }
    emptyState.classList.remove('show');

    // 3. Render Chart
    renderChart(categories);

    // 4. Render List
    renderList(categories);
  }

  /**
   * Renders a purely CSS-based conic-gradient donut chart.
   */
  function renderChart(categories) {
    let gradientStops = [];
    let currentDegree = 0;

    categories.forEach(cat => {
      const degrees = (cat.pct / 100) * 360;
      const endDegree = currentDegree + degrees;
      gradientStops.push(`${cat.color} ${currentDegree}deg ${endDegree}deg`);
      currentDegree = endDegree;
    });

    // Create the generic placeholder visual
    const bg = `conic-gradient(${gradientStops.join(', ')})`;
    chartContainer.innerHTML = `<div class="donut-chart" style="background: ${bg};"></div>`;
  }

  function renderList(categories) {
    let delay = 0;
    categoryList.innerHTML = categories.map(cat => {
      const amtStr = '₹' + cat.amount.toLocaleString('en-IN');
      const pctStr = cat.pct.toFixed(1) + '%';
      const row = `
        <div class="cat-item" style="animation-delay:${delay}s">
          <div class="cat-dot" style="background:${cat.color}; box-shadow:0 0 8px ${cat.color}40;"></div>
          <div class="cat-info">
            <div class="cat-name">${escapeHtml(cat.name)}</div>
            <div class="cat-bar-bg">
              <div class="cat-bar-fill" style="width:0; background:${cat.color};"></div>
            </div>
          </div>
          <div class="cat-stats">
            <div class="cat-amount">${amtStr}</div>
            <div class="cat-pct">${pctStr}</div>
          </div>
        </div>
      `;
      delay += 0.05;
      return row;
    }).join('');

    // Trigger bar fill animation next frame
    requestAnimationFrame(() => {
      const fills = categoryList.querySelectorAll('.cat-bar-fill');
      categories.forEach((cat, i) => {
        if(fills[i]) fills[i].style.width = `${cat.pct}%`;
      });
    });
  }

  function escapeHtml(str) {
    const d = document.createElement('div');
    d.textContent = str;
    return d.innerHTML;
  }

  // ── Boot ────────────────────────────────────────────────────
  document.addEventListener('DOMContentLoaded', init);
})();
