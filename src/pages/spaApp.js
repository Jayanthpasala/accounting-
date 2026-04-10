import { transactionService } from '../services/transactionService.js';
import { dashboardService } from '../services/dashboardService.js';
import { formatCurrency, formatDateISO } from '../utils/calculations.js';
import { escapeHtml } from '../components/ui.js';

(function () {
  const today = formatDateISO(new Date());
  const state = {
    type: 'sale',
    date: today,
    categories: window.Config.get().categories,
    businesses: window.Config.get().businesses
  };

  const todayLabel = document.getElementById('todayLabel');
  const kpiSales = document.getElementById('kpiSales');
  const kpiExpenses = document.getElementById('kpiExpenses');
  const kpiProfit = document.getElementById('kpiProfit');
  const txnList = document.getElementById('txnList');
  const txnEmpty = document.getElementById('txnEmpty');
  const refreshBtn = document.getElementById('refreshBtn');

  const addTxnFab = document.getElementById('addTxnFab');
  const txnModal = document.getElementById('txnModal');
  const closeModal = document.getElementById('closeModal');
  const typeToggle = document.getElementById('typeToggle');
  const txnAmount = document.getElementById('txnAmount');
  const txnCategory = document.getElementById('txnCategory');
  const txnNote = document.getElementById('txnNote');
  const recentCats = document.getElementById('recentCats');
  const saveTxn = document.getElementById('saveTxn');
  const modalError = document.getElementById('modalError');

  function init() {
    todayLabel.textContent = new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    bindEvents();
    renderCategoryOptions();
    refreshDashboard();
  }

  function bindEvents() {
    refreshBtn.addEventListener('click', refreshDashboard);
    addTxnFab.addEventListener('click', openModal);
    closeModal.addEventListener('click', closeTxnModal);
    txnModal.addEventListener('click', (e) => {
      if (e.target === txnModal) closeTxnModal();
    });

    typeToggle.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.type = btn.dataset.type;
        typeToggle.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
        renderCategoryOptions();
        renderRecentCategories().catch(() => {});
      });
    });

    document.querySelectorAll('.quick-btn[data-amount]').forEach((btn) => {
      btn.addEventListener('click', () => {
        txnAmount.value = String(Number(btn.dataset.amount || 0));
        txnAmount.focus();
      });
    });

    saveTxn.addEventListener('click', handleSaveTransaction);
  }

  async function refreshDashboard() {
    refreshBtn.disabled = true;
    const summary = await dashboardService.getDailySummary(state.date, 'all');
    kpiSales.textContent = formatCurrency(summary.totalSales);
    kpiExpenses.textContent = formatCurrency(summary.totalExpenses);
    kpiProfit.textContent = formatCurrency(summary.profit);

    const txns = await transactionService.getTransactions({ date: state.date });
    const sorted = [...txns].sort((a, b) => new Date(b.createdAt || b.created_at || 0) - new Date(a.createdAt || a.created_at || 0));

    if (!sorted.length) {
      txnList.innerHTML = '';
      txnEmpty.style.display = 'block';
    } else {
      txnEmpty.style.display = 'none';
      txnList.innerHTML = sorted.slice(0, 30).map((t) => {
        const amount = Number(t.amount || 0);
        const sign = t.type === 'expense' ? '-' : '+';
        return `<article class="txn-item">
          <div>
            <div>${escapeHtml(t.category || 'Uncategorized')}</div>
            <div class="txn-meta">${escapeHtml(t.note || 'No note')} • ${escapeHtml(t.status || 'pending')}</div>
          </div>
          <strong class="txn-amt ${escapeHtml(t.type || 'sale')}">${sign}${formatCurrency(Math.abs(amount))}</strong>
        </article>`;
      }).join('');
    }
    refreshBtn.disabled = false;
  }

  function renderCategoryOptions() {
    const options = state.categories[state.type] || [];
    txnCategory.innerHTML = options.map((cat) => `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`).join('');
  }

  async function renderRecentCategories() {
    const recent = await transactionService.getTransactions({ type: state.type });
    const seen = new Set();
    const top = recent
      .map((t) => t.category)
      .filter(Boolean)
      .filter((c) => {
        if (seen.has(c)) return false;
        seen.add(c);
        return true;
      })
      .slice(0, 4);

    if (!top.length) {
      recentCats.innerHTML = '';
      return;
    }

    recentCats.innerHTML = `<span class="muted">Recent:</span>${top.map((c) => `<button class="quick-btn" data-category="${escapeHtml(c)}">${escapeHtml(c)}</button>`).join('')}`;
    recentCats.querySelectorAll('[data-category]').forEach((btn) => {
      btn.addEventListener('click', () => {
        txnCategory.value = btn.dataset.category || txnCategory.value;
      });
    });
  }

  function openModal() {
    modalError.textContent = '';
    txnAmount.value = '';
    txnNote.value = '';
    renderCategoryOptions();
    renderRecentCategories().catch(() => {});
    txnModal.classList.add('show');
  }

  function closeTxnModal() {
    txnModal.classList.remove('show');
  }

  async function handleSaveTransaction() {
    const amount = Number(txnAmount.value);
    const category = txnCategory.value;

    if (!Number.isFinite(amount) || amount <= 0) {
      modalError.textContent = 'Enter a valid amount.';
      return;
    }
    if (!category) {
      modalError.textContent = 'Choose a category.';
      return;
    }

    saveTxn.disabled = true;
    modalError.textContent = '';

    try {
      await transactionService.addTransaction({
        type: state.type,
        amount,
        category,
        businessId: Object.keys(state.businesses)[0],
        date: state.date,
        note: txnNote.value.trim() || null,
        createdBy: (window.CurrentUser && (window.CurrentUser.username || window.CurrentUser.email)) || 'current_user',
        status: 'pending'
      });

      closeTxnModal();
      await refreshDashboard();
    } catch (error) {
      modalError.textContent = `Save failed: ${error.message || 'Unknown error'}`;
    } finally {
      saveTxn.disabled = false;
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
