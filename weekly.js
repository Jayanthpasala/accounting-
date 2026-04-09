/**
 * BI + Accounting Control — Weekly Summary
 */

(function () {
  'use strict';

  // ── DOM References ──────────────────────────────────────────
  const filterBusiness = document.getElementById('filterBusiness');
  const dateRangeText  = document.getElementById('dateRangeText');
  
  const valSales       = document.getElementById('valSales');
  const valExp         = document.getElementById('valExp');
  
  const valProfit      = document.getElementById('valProfit');
  const trendBadge     = document.getElementById('trendBadge');
  const trendDesc      = document.getElementById('trendDesc');

  const topExpenseName = document.getElementById('topExpenseName');
  const topExpenseVal  = document.getElementById('topExpenseVal');

  // Dates
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  
  const d7Ago = new Date(today);
  d7Ago.setDate(d7Ago.getDate() - 6);
  d7Ago.setHours(0, 0, 0, 0);

  const d14Ago = new Date(d7Ago);
  d14Ago.setDate(d14Ago.getDate() - 7);
  d14Ago.setHours(0, 0, 0, 0);

  const d8Ago = new Date(d7Ago);
  d8Ago.setDate(d8Ago.getDate() - 1);
  d8Ago.setHours(23, 59, 59, 999);

  // ── Init ────────────────────────────────────────────────────
  function init() {
    populateBusinesses();
    dateRangeText.textContent = `${formatD(d7Ago)} — ${formatD(today)}`;
    
    filterBusiness.addEventListener('change', refresh);
    refresh();
  }

  function formatD(d) {
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  }

  function populateBusinesses() {
    const biz = Config.get().businesses;
    Object.entries(biz).forEach(([id, name]) => {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = name;
      filterBusiness.appendChild(opt);
    });
  }

  // ── Logic ───────────────────────────────────────────────────
  function refresh() {
    const biz = filterBusiness.value;
    const all = JSON.parse(localStorage.getItem('transactions') || '[]');
    
    // Bins
    let curSales = 0, curExp = 0;
    let prevSales = 0, prevExp = 0;
    
    // Track expenses by category for current week
    const expCategories = {};

    all.forEach(t => {
      if (t.status === 'rejected') return;
      if (biz !== 'all' && t.business_id !== biz) return;

      const tDate = new Date(t.date + 'T12:00:00');
      const amt = parseFloat(t.amount) || 0;

      // Current 7 days
      if (tDate >= d7Ago && tDate <= today) {
        if (t.type === 'sale') curSales += amt;
        if (t.type === 'expense') {
          curExp += amt;
          expCategories[t.category] = (expCategories[t.category] || 0) + amt;
        }
      }
      
      // Previous 7 days
      if (tDate >= d14Ago && tDate <= d8Ago) {
        if (t.type === 'sale') prevSales += amt;
        if (t.type === 'expense') prevExp += amt;
      }
    });

    const curProfit = curSales - curExp;
    const prevProfit = prevSales - prevExp;

    // Render Basic
    valSales.textContent = '₹' + curSales.toLocaleString('en-IN');
    valExp.textContent   = '₹' + curExp.toLocaleString('en-IN');
    
    valProfit.textContent = (curProfit < 0 ? '-' : '') + '₹' + Math.abs(curProfit).toLocaleString('en-IN');

    // Render Trend
    let pct = 0;
    if (prevProfit !== 0) {
      pct = ((curProfit - prevProfit) / Math.abs(prevProfit)) * 100;
    }
    
    if (prevProfit === 0 && curProfit > 0) {
      trendBadge.textContent = '↑ 100%';
      trendBadge.className = 'trend-badge up';
    } else if (prevProfit === 0 && curProfit <= 0) {
      trendBadge.textContent = '— ±0%';
      trendBadge.className = 'trend-badge neutral';
    } else {
      const pStr = Math.abs(pct).toFixed(1) + '%';
      if (pct > 0) {
        trendBadge.textContent = `↑ ${pStr}`;
        trendBadge.className = 'trend-badge up';
      } else if (pct < 0) {
        trendBadge.textContent = `↓ ${pStr}`;
        trendBadge.className = 'trend-badge down';
      } else {
        trendBadge.textContent = `— 0%`;
        trendBadge.className = 'trend-badge neutral';
      }
    }
    
    // Trend desc
    trendDesc.textContent = `Compared to previous 7 days (₹${prevProfit.toLocaleString('en-IN')})`;

    // Top Expense
    let topName = 'No expenses';
    let topVal = 0;
    
    Object.entries(expCategories).forEach(([cat, amt]) => {
      if (amt > topVal) {
        topVal = amt;
        topName = cat;
      }
    });

    topExpenseName.textContent = topName;
    topExpenseVal.textContent = '₹' + topVal.toLocaleString('en-IN');
  }

  // ── Boot ────────────────────────────────────────────────────
  document.addEventListener('DOMContentLoaded', init);
})();
