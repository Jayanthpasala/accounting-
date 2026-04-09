/**
 * BI + Accounting Control — Export Logic
 * Filters transactions dynamically and generates a CSV.
 */

(function () {
  'use strict';

  // ── DOM ─────────────────────────────────────────────────────
  const dateFrom     = document.getElementById('dateFrom');
  const dateTo       = document.getElementById('dateTo');
  const filterBiz    = document.getElementById('filterBusiness');
  const filterStatus = document.getElementById('filterStatus');
  
  const prevCount    = document.getElementById('prevCount');
  const prevSales    = document.getElementById('prevSales');
  const prevExp      = document.getElementById('prevExp');
  const prevProfit   = document.getElementById('prevProfit');
  
  const exportBtn    = document.getElementById('exportBtn');

  // Business names now pulled from Config

  let currentFilteredList = [];
  let currentMetrics = { sales: 0, expenses: 0, profit: 0, count: 0 };

  // ── Init ────────────────────────────────────────────────────
  function init() {
    populateBusinesses();
    bindFilters();
    setDefaultDates();
    calculatePreview();
    
    exportBtn.addEventListener('click', handleExport);
  }

  function populateBusinesses() {
    const biz = Config.get().businesses;
    filterBiz.innerHTML = '<option value="all">All Businesses</option>';
    Object.entries(biz).forEach(([id, name]) => {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = name;
      filterBiz.appendChild(opt);
    });
  }

  function bindFilters() {
    [dateFrom, dateTo, filterBiz, filterStatus].forEach(el => {
      el.addEventListener('change', calculatePreview);
    });
  }

  function setDefaultDates() {
    const today = new Date();
    const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
    
    dateFrom.value = formatISO(firstDay);
    dateTo.value   = formatISO(today);
  }
  
  function formatISO(d) {
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  }

  // ── Processing ──────────────────────────────────────────────
  function calculatePreview() {
    const allTxns = JSON.parse(localStorage.getItem('transactions') || '[]');
    
    // Values
    const startDate = new Date(dateFrom.value + 'T00:00:00');
    const endDate   = new Date(dateTo.value + 'T23:59:59');
    const biz       = filterBiz.value;
    const stat      = filterStatus.value;

    currentMetrics = { sales: 0, expenses: 0, profit: 0, count: 0 };

    currentFilteredList = allTxns.filter(t => {
      // Status
      if (t.status === 'rejected') return false;
      if (stat === 'approved' && t.status !== 'approved') return false;

      // Business
      if (biz !== 'all' && t.business_id !== biz) return false;

      // Date range
      const tD = new Date(t.date + 'T12:00:00');
      if (dateFrom.value && tD < startDate) return false;
      if (dateTo.value && tD > endDate) return false;

      return true;
    });

    // Run aggregations
    currentFilteredList.forEach(t => {
      const amt = parseFloat(t.amount) || 0;
      currentMetrics.count++;
      if (t.type === 'sale') {
        currentMetrics.sales += amt;
      } else {
        currentMetrics.expenses += amt;
      }
    });
    currentMetrics.profit = currentMetrics.sales - currentMetrics.expenses;

    updateUI();
  }

  function updateUI() {
    prevCount.textContent  = currentMetrics.count;
    prevSales.textContent  = '₹' + currentMetrics.sales.toLocaleString('en-IN');
    prevExp.textContent    = '₹' + currentMetrics.expenses.toLocaleString('en-IN');
    
    prevProfit.textContent = '₹' + Math.abs(currentMetrics.profit).toLocaleString('en-IN');
    if (currentMetrics.profit < 0) {
      prevProfit.textContent = '-' + prevProfit.textContent;
      prevProfit.style.color = 'var(--expense)';
    } else {
      prevProfit.style.color = 'var(--profit)';
    }
    
    // Disable download if empty
    exportBtn.style.opacity = currentMetrics.count === 0 ? '0.5' : '1';
    exportBtn.style.pointerEvents = currentMetrics.count === 0 ? 'none' : 'auto';
  }

  // ── CSV Generation ──────────────────────────────────────────
  function handleExport() {
    if (currentFilteredList.length === 0) return;

    // Loading UX
    exportBtn.classList.add('loading');

    setTimeout(() => {
      const csvString = buildCSV(currentFilteredList);
      triggerDownload(csvString);
      exportBtn.classList.remove('loading');
    }, 800);
  }

  function buildCSV(txns) {
    const headers = ['Transaction ID', 'Date', 'Type', 'Amount', 'Category', 'Business Location', 'Status', 'Note'];
    let rows = [headers.join(',')];

    // Sort ascending by date
    const sorted = [...txns].sort((a,b) => new Date(a.date) - new Date(b.date));

    sorted.forEach(t => {
      const bName = Config.getBizName(t.business_id);
      // Escape commas in notes/categories by wrapping in quotes
      const safeNote = t.note ? `"${t.note.replace(/"/g, '""')}"` : '';
      const safeCat = `"${t.category}"`;
      
      const rowData = [
        t.id,
        t.date,
        t.type,
        t.amount,
        safeCat,
        `"${bName}"`,
        t.status,
        safeNote
      ];
      rows.push(rowData.join(','));
    });

    // Add empty spacer
    rows.push('');
    rows.push('');

    // Add summary block at the bottom
    rows.push('SUMMARY,,,,,');
    rows.push(`Total Transactions,${currentMetrics.count},,,,,`);
    rows.push(`Total Sales,${currentMetrics.sales},,,,,`);
    rows.push(`Total Expenses,${currentMetrics.expenses},,,,,`);
    rows.push(`Net Profit,${currentMetrics.profit},,,,,`);

    return rows.join('\n');
  }

  function triggerDownload(csvContent) {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    
    const bName = filterBiz.value === 'all' ? 'AllBiz' : filterBiz.value;
    const fileName = `Accounting_Export_${bName}_${dateFrom.value}_to_${dateTo.value}.csv`;

    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", fileName);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  // ── Boot ────────────────────────────────────────────────────
  document.addEventListener('DOMContentLoaded', init);
})();
