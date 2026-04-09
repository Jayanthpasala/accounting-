/**
 * BI + Accounting Control — Settings Logic
 * Binds UI inputs to the Config model, handling additions, removals, and saving state.
 */

(function () {
  'use strict';

  // State representation
  let st = null;

  // DOM
  const inAbsolute = document.getElementById('setAbsolute');
  const inMultiplier = document.getElementById('setMultiplier');
  
  const listBiz = document.getElementById('listBiz');
  const addBizInput = document.getElementById('addBizInput');
  const addBizBtn = document.getElementById('addBizBtn');

  const tabSale = document.getElementById('tabSale');
  const tabExpense = document.getElementById('tabExpense');
  const listCatSale = document.getElementById('listCatSale');
  const listCatExpense = document.getElementById('listCatExpense');
  const addCatInput = document.getElementById('addCatInput');
  const addCatBtn = document.getElementById('addCatBtn');

  const saveTopBtn = document.getElementById('saveTopBtn');
  const toast = document.getElementById('toast');

  let activeCatTab = 'sale';

  function init() {
    // Deep clone to avoid mutating local storage implicitly before saving
    st = JSON.parse(JSON.stringify(Config.get()));

    bindThresholds();
    bindTabs();
    bindBizFlow();
    bindCatFlow();

    saveTopBtn.addEventListener('click', handleSave);

    renderAll();
  }

  // ── Render Form ─────────────────────────────────────────────
  function renderAll() {
    inAbsolute.value = st.thresholds.absoluteCeiling;
    inMultiplier.value = st.thresholds.multiplierCeiling;
    renderBiz();
    renderCats();
  }

  function bindThresholds() {
    inAbsolute.addEventListener('input', (e) => st.thresholds.absoluteCeiling = parseFloat(e.target.value) || 0);
    inMultiplier.addEventListener('input', (e) => st.thresholds.multiplierCeiling = parseFloat(e.target.value) || 0);
  }

  // ── Business Rendering ──────────────────────────────────────
  function renderBiz() {
    const html = Object.entries(st.businesses).map(([id, name]) => {
      return `
        <li class="list-item">
          <span class="item-text">${escapeHtml(name)}</span>
          <button class="del-btn" data-type="biz" data-id="${id}" title="Remove Business">
            <svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </li>
      `;
    }).join('');
    
    listBiz.innerHTML = html || `<li class="list-item" style="color:var(--text-dim);font-size:0.8rem;">No businesses defined.</li>`;
    bindDeletes();
  }

  function bindBizFlow() {
    addBizBtn.addEventListener('click', () => {
      const val = addBizInput.value.trim();
      if (!val) return;
      
      const newId = Config.generateBizId();
      st.businesses[newId] = val;
      
      addBizInput.value = '';
      renderBiz();
    });
    
    addBizInput.addEventListener('keydown', (e) => {
      if(e.key === 'Enter') addBizBtn.click();
    });
  }

  // ── Category Rendering ──────────────────────────────────────
  function bindTabs() {
    tabSale.addEventListener('click', () => {
      activeCatTab = 'sale';
      tabSale.classList.add('active'); tabExpense.classList.remove('active');
      listCatSale.style.display = 'flex'; listCatExpense.style.display = 'none';
    });
    tabExpense.addEventListener('click', () => {
      activeCatTab = 'expense';
      tabExpense.classList.add('active'); tabSale.classList.remove('active');
      listCatExpense.style.display = 'flex'; listCatSale.style.display = 'none';
    });
  }

  function renderCats() {
    // Sales
    listCatSale.innerHTML = st.categories.sale.map((cat, idx) => `
      <li class="list-item">
        <span class="item-text">${escapeHtml(cat)}</span>
        <button class="del-btn" data-type="cat" data-group="sale" data-idx="${idx}">
          <svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </li>
    `).join('');

    // Expenses
    listCatExpense.innerHTML = st.categories.expense.map((cat, idx) => `
      <li class="list-item">
        <span class="item-text">${escapeHtml(cat)}</span>
        <button class="del-btn" data-type="cat" data-group="expense" data-idx="${idx}">
          <svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </li>
    `).join('');

    bindDeletes();
  }

  function bindCatFlow() {
    addCatBtn.addEventListener('click', () => {
      const val = addCatInput.value.trim();
      if (!val) return;
      
      st.categories[activeCatTab].push(val);
      
      addCatInput.value = '';
      renderCats();
    });
    
    addCatInput.addEventListener('keydown', (e) => {
      if(e.key === 'Enter') addCatBtn.click();
    });
  }

  // ── Global Deletes ──────────────────────────────────────────
  function bindDeletes() {
    document.querySelectorAll('.del-btn').forEach(btn => {
      // prevent multiple bindings by removing class or using a one-time wrapper
      // a simpler way is to just re-query in the render functions safely
      btn.onclick = (e) => {
        const type = btn.dataset.type;
        if (type === 'biz') {
          const id = btn.dataset.id;
          delete st.businesses[id];
          renderBiz();
        } else if (type === 'cat') {
          const group = btn.dataset.group;
          const idx = parseInt(btn.dataset.idx, 10);
          st.categories[group].splice(idx, 1);
          renderCats();
        }
      };
    });
  }

  // ── Save ────────────────────────────────────────────────────
  function handleSave() {
    Config.save(st);
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 2500);
  }

  function escapeHtml(str) {
    const d = document.createElement('div');
    d.textContent = str;
    return d.innerHTML;
  }

  document.addEventListener('DOMContentLoaded', init);
})();
