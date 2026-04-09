/**
 * BI + Accounting Control - POS Report Upload
 * Handles file upload, simulated OCR extraction, and payment reconciliation.
 */

(function () {
  'use strict';

  const stepUpload = document.getElementById('stepUpload');
  const stepProcessing = document.getElementById('stepProcessing');
  const stepReview = document.getElementById('stepReview');

  const uploadZone = document.getElementById('uploadZone');
  const fileInput = document.getElementById('fileInput');
  const previewArea = document.getElementById('previewArea');

  const reviewForm = document.getElementById('reviewForm');
  const dateEl = document.getElementById('date');
  const businessEl = document.getElementById('business');

  const valTotal = document.getElementById('totalSales');
  const valCash = document.getElementById('valCash');
  const valUpi = document.getElementById('valUpi');
  const valCard = document.getElementById('valCard');

  const breakdownWarning = document.getElementById('breakdownWarning');
  const breakdownWarningText = document.getElementById('breakdownWarningText');
  const submitBtn = document.getElementById('submitBtn');
  const cancelBtn = document.getElementById('cancelBtn');
  const toast = document.getElementById('toast');
  const toastMsg = document.getElementById('toastMsg');

  const RECONCILE_EPSILON = 0.01;

  let currentFile = null;

  function init() {
    setDefaultDate();
    populateBusinesses();
    bindDragAndDrop();
    fileInput.addEventListener('change', handleFileSelect);

    [valTotal, valCash, valUpi, valCard].forEach((el) => {
      el.addEventListener('input', checkBreakdownTotal);
    });

    reviewForm.addEventListener('submit', handleSubmit);
    cancelBtn.addEventListener('click', resetAll);
  }

  function setDefaultDate() {
    const today = new Date();
    dateEl.value = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  }

  function populateBusinesses() {
    const biz = Config.get().businesses;
    businessEl.innerHTML = '<option value="" disabled selected>Select location</option>';
    Object.entries(biz).forEach(([id, name]) => {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = name;
      businessEl.appendChild(opt);
    });
  }

  function bindDragAndDrop() {
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach((ev) => {
      uploadZone.addEventListener(ev, preventDefaults, false);
    });

    ['dragenter', 'dragover'].forEach((ev) => {
      uploadZone.addEventListener(ev, () => uploadZone.classList.add('dragover'), false);
    });

    ['dragleave', 'drop'].forEach((ev) => {
      uploadZone.addEventListener(ev, () => uploadZone.classList.remove('dragover'), false);
    });

    uploadZone.addEventListener('drop', (e) => {
      const dt = e.dataTransfer;
      const files = dt.files;
      if (files && files.length) {
        processFile(files[0]);
      }
    }, false);
  }

  function preventDefaults(e) {
    e.preventDefault();
    e.stopPropagation();
  }

  function handleFileSelect(e) {
    if (e.target.files && e.target.files.length) {
      processFile(e.target.files[0]);
    }
  }

  function processFile(file) {
    if (!file.type.startsWith('image/') && file.type !== 'application/pdf') {
      alert('Please upload an image or PDF file.');
      return;
    }

    currentFile = file;

    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = (event) => {
        previewArea.innerHTML = `<img src="${event.target.result}" alt="Report Preview" />`;
      };
      reader.readAsDataURL(file);
    } else {
      previewArea.innerHTML = '<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>';
    }

    goToStep('processing');

    setTimeout(() => {
      simulateOcrExtraction();
      goToStep('review');
    }, Math.random() * 1000 + 1500);
  }

  function simulateOcrExtraction() {
    if (Math.random() > 0.2) {
      const total = Math.floor(Math.random() * 50000) + 15000;

      let remaining = total;
      const upi = Math.floor(remaining * (Math.random() * 0.5 + 0.3));
      remaining -= upi;
      const card = Math.floor(remaining * (Math.random() * 0.7));
      remaining -= card;
      const cash = remaining;

      valTotal.value = total.toFixed(2);
      valUpi.value = upi.toFixed(2);
      valCard.value = card.toFixed(2);
      valCash.value = cash.toFixed(2);
    } else {
      valTotal.value = '';
      valUpi.value = '';
      valCard.value = '';
      valCash.value = '';
    }

    checkBreakdownTotal();
  }

  function goToStep(step) {
    stepUpload.classList.remove('active');
    stepProcessing.classList.remove('active');
    stepReview.classList.remove('active');

    if (step === 'upload') stepUpload.classList.add('active');
    if (step === 'processing') stepProcessing.classList.add('active');
    if (step === 'review') stepReview.classList.add('active');
  }

  function parseAmount(value) {
    const parsed = parseFloat(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function getReconciliationState() {
    const total = parseAmount(valTotal.value);
    const cash = parseAmount(valCash.value);
    const upi = parseAmount(valUpi.value);
    const card = parseAmount(valCard.value);
    const methodSum = cash + upi + card;
    const difference = total - methodSum;
    const hasNegative = total < 0 || cash < 0 || upi < 0 || card < 0;
    const hasAnyMethod = cash > 0 || upi > 0 || card > 0;
    const isMismatch = Math.abs(difference) > RECONCILE_EPSILON;

    return {
      total,
      cash,
      upi,
      card,
      methodSum,
      difference,
      hasNegative,
      hasAnyMethod,
      isMismatch,
      isMatched: !isMismatch
    };
  }

  function setBreakdownWarning(show, message) {
    if (show) {
      breakdownWarningText.textContent = message;
      breakdownWarning.classList.add('show');
      submitBtn.disabled = true;
      return false;
    }

    breakdownWarning.classList.remove('show');
    submitBtn.disabled = false;
    return true;
  }

  function checkBreakdownTotal() {
    const state = getReconciliationState();

    if (state.hasNegative) {
      return setBreakdownWarning(true, 'Amounts cannot be negative.');
    }

    if (state.total <= 0) {
      return setBreakdownWarning(true, 'Enter total sales above 0 to reconcile.');
    }

    if (!state.hasAnyMethod) {
      return setBreakdownWarning(true, 'Enter at least one payment method amount.');
    }

    if (state.isMismatch) {
      const message = `Mismatch: total ${state.total.toFixed(2)} vs methods ${state.methodSum.toFixed(2)} (difference ${state.difference.toFixed(2)}).`;
      return setBreakdownWarning(true, message);
    }

    return setBreakdownWarning(false, '');
  }

  function handleSubmit(e) {
    e.preventDefault();

    if (!businessEl.value) {
      businessEl.closest('.field').classList.add('has-error');
      return;
    }

    if (!checkBreakdownTotal()) {
      shakeButton();
      return;
    }

    const state = getReconciliationState();
    const total = state.total;
    if (total <= 0) return;

    const note = `POS Extraction (Cash: ${state.cash}, UPI: ${state.upi}, Card: ${state.card})`;

    const txn = {
      id: 'txn_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      type: 'sale',
      amount: total,
      category: 'Dine-in Sales',
      business_id: businessEl.value,
      date: dateEl.value,
      note,
      payment_methods: {
        cash: state.cash,
        upi: state.upi,
        card: state.card
      },
      reconciliation: {
        total_sales: total,
        method_sum: state.methodSum,
        difference: state.difference,
        is_matched: state.isMatched,
        validated_at: new Date().toISOString()
      },
      status: 'pending',
      created_by: 'current_user',
      created_at: new Date().toISOString()
    };

    setLoading(true);
    setTimeout(() => {
      const stored = JSON.parse(localStorage.getItem('transactions') || '[]');
      stored.push(txn);
      localStorage.setItem('transactions', JSON.stringify(stored));

      const reconciliations = JSON.parse(localStorage.getItem('payment_reconciliations') || '[]');
      reconciliations.push({
        id: 'recon_' + Date.now().toString(36),
        transaction_id: txn.id,
        business_id: txn.business_id,
        date: txn.date,
        total_sales: total,
        cash: state.cash,
        upi: state.upi,
        card: state.card,
        method_sum: state.methodSum,
        difference: state.difference,
        is_matched: state.isMatched,
        created_at: new Date().toISOString()
      });
      localStorage.setItem('payment_reconciliations', JSON.stringify(reconciliations));

      if (window.AuditLog) {
        window.AuditLog.logTxnCreated(txn.created_by, txn);
      }

      setLoading(false);
      showToast(`POS Report Saved (Total: ${total.toLocaleString('en-IN')})`);
      setTimeout(resetAll, 1000);
    }, 600);
  }

  function setLoading(on) {
    submitBtn.classList.toggle('loading', on);
    submitBtn.disabled = on;
  }

  function shakeButton() {
    submitBtn.style.animation = 'shake 0.4s ease';
    submitBtn.addEventListener('animationend', () => {
      submitBtn.style.animation = '';
    }, { once: true });
  }

  function showToast(msg) {
    toastMsg.textContent = msg;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 3000);
  }

  function resetAll() {
    currentFile = null;
    fileInput.value = '';
    previewArea.innerHTML = '';
    reviewForm.reset();
    setDefaultDate();
    breakdownWarning.classList.remove('show');
    breakdownWarningText.textContent = 'Payment mismatch detected.';
    submitBtn.disabled = false;
    businessEl.closest('.field').classList.remove('has-error');
    goToStep('upload');
  }

  document.addEventListener('DOMContentLoaded', init);
})();
