/**
 * BI + Accounting Control — Cash Flow
 */

(function () {
  'use strict';

  // ── DOM References ──────────────────────────────────────────
  const filterDate     = document.getElementById('filterDate');
  const filterBusiness = document.getElementById('filterBusiness');
  
  const inputOpening   = document.getElementById('inputOpening');
  
  const countSales     = document.getElementById('countSales');
  const countExp       = document.getElementById('countExp');
  
  const valSales       = document.getElementById('valSales');
  const valExp         = document.getElementById('valExp');
  const valClosing     = document.getElementById('valClosing');
  
  const saveBtn        = document.getElementById('saveBtn');
  const toast          = document.getElementById('toast');

  let currentMetrics = { sales: 0, expenses: 0, scount: 0, ecount: 0 };
  let savedBalances = {};

  // ── Init ────────────────────────────────────────────────────
  function init() {
    loadBalances();
    populateBusinesses();
    setDefaultDate();
    bindEvents();
    refresh();
  }

  function loadBalances() {
    savedBalances = JSON.parse(localStorage.getItem('cash_flow_balances') || '{}');
  }

  function saveBalances() {
    localStorage.setItem('cash_flow_balances', JSON.stringify(savedBalances));
  }

  function populateBusinesses() {
    const biz = Config.get().businesses;
    // We only want specific businesses or the first one, 'all' doesn't mean much for a single physical till
    let first = true;
    Object.entries(biz).forEach(([id, name]) => {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = name;
      if (first) {
        opt.selected = true;
        first = false;
      }
      filterBusiness.appendChild(opt);
    });
  }

  function setDefaultDate() {
    const today = new Date();
    filterDate.value = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  }

  function bindEvents() {
    filterDate.addEventListener('change', refresh);
    filterBusiness.addEventListener('change', refresh);
    inputOpening.addEventListener('input', calculateClosing);
    saveBtn.addEventListener('click', handleSave);
  }

  // ── Logic ───────────────────────────────────────────────────
  function refresh() {
    const date = filterDate.value;
    const biz = filterBusiness.value;
    
    if (!date || !biz) return;

    // Retrieve saved opening balance if exists
    const key = `${date}_${biz}`;
    if (savedBalances[key] !== undefined) {
      inputOpening.value = savedBalances[key];
    } else {
      inputOpening.value = 0; // Default to 0
    }

    // Process transactions
    const all = JSON.parse(localStorage.getItem('transactions') || '[]');
    
    currentMetrics = { sales: 0, expenses: 0, scount: 0, ecount: 0 };

    all.forEach(t => {
      if (t.status === 'rejected') return;
      if (t.business_id !== biz) return;
      if (t.date !== date) return;

      const amt = parseFloat(t.amount) || 0;
      if (t.type === 'sale') {
        currentMetrics.sales += amt;
        currentMetrics.scount++;
      } else if (t.type === 'expense') {
        currentMetrics.expenses += amt;
        currentMetrics.ecount++;
      }
    });

    updateUI();
  }

  function updateUI() {
    countSales.textContent = `${currentMetrics.scount} Transaction${currentMetrics.scount !== 1 ? 's' : ''}`;
    countExp.textContent   = `${currentMetrics.ecount} Transaction${currentMetrics.ecount !== 1 ? 's' : ''}`;
    
    valSales.textContent = '+₹' + currentMetrics.sales.toLocaleString('en-IN');
    valExp.textContent   = '-₹' + currentMetrics.expenses.toLocaleString('en-IN');
    
    calculateClosing();
  }

  function calculateClosing() {
    const openingStr = inputOpening.value.replace(/[^0-9.-]+/g,"");
    const opening = parseFloat(openingStr) || 0;
    
    const closing = opening + currentMetrics.sales - currentMetrics.expenses;
    
    valClosing.textContent = '₹' + closing.toLocaleString('en-IN');
    
    if(closing < 0) {
      valClosing.className = 'ledger-val negative';
    } else {
      valClosing.className = 'ledger-val neutral';
    }
  }

  function handleSave() {
    const date = filterDate.value;
    const biz = filterBusiness.value;
    if (!date || !biz) return;

    const openingStr = inputOpening.value.replace(/[^0-9.-]+/g,"");
    const opening = parseFloat(openingStr) || 0;

    const key = `${date}_${biz}`;
    savedBalances[key] = opening;
    saveBalances();

    // Audit log
    if (window.AuditLog) {
      window.AuditLog.logEntry('transaction_edited', {
        user: 'current_user',
        meta: {
          action: 'Updated Cash Flow Opening Balance',
          business_id: biz,
          date: date,
          amount: opening
        }
      });
    }

    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 3000);
  }

  // ── Boot ────────────────────────────────────────────────────
  document.addEventListener('DOMContentLoaded', init);
})();
