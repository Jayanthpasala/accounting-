/**
 * BI + Accounting Control — Validation Engine
 * Centralised validation rules, error handling, and anomaly detection.
 * Shared across all forms.
 */

const Validator = (function () {
  'use strict';

  // ── Configurable Thresholds ─────────────────────────────────
  // Minimum transactions needed before average-based check kicks in
  const MIN_HISTORY = 3;

  // ── Rule Definitions ────────────────────────────────────────
  // Each rule: { test(value, formData) => bool, msg: string, severity: 'error' | 'warning' }

  const RULES = {
    amount: [
      {
        test: (v) => v !== '' && v !== null && v !== undefined,
        msg:  'Amount is required.',
        severity: 'error',
      },
      {
        test: (v) => {
          const n = parseFloat(v);
          return !isNaN(n) && n > 0;
        },
        msg:  'Amount must be greater than 0.',
        severity: 'error',
      },
      {
        test: (v) => {
          const n = parseFloat(v);
          return !isNaN(n) && isFinite(n);
        },
        msg:  'Enter a valid number.',
        severity: 'error',
      },
    ],
    category: [
      {
        test: (v) => v !== '' && v !== null,
        msg:  'Please select a category.',
        severity: 'error',
      },
    ],
    business: [
      {
        test: (v) => v !== '' && v !== null,
        msg:  'Please select a business.',
        severity: 'error',
      },
    ],
    date: [
      {
        test: (v) => v !== '' && v !== null,
        msg:  'Date is required.',
        severity: 'error',
      },
      {
        test: (v) => !isNaN(Date.parse(v)),
        msg:  'Enter a valid date.',
        severity: 'error',
      },
      {
        test: (v) => {
          const d = new Date(v);
          const now = new Date();
          // Allow up to 30 days in the past, not in the future
          const thirtyDaysAgo = new Date(now);
          thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
          return d <= now && d >= thirtyDaysAgo;
        },
        msg:  'Date must be within the last 30 days and not in the future.',
        severity: 'warning',
      },
    ],
  };

  // ── Core Validation ─────────────────────────────────────────

  /**
   * Validate a single field.
   * @param {string} fieldName
   * @param {*} value
   * @param {object} [formData] - entire form data for cross-field checks
   * @returns {{ valid: boolean, errors: Array<{msg, severity}> }}
   */
  function validateField(fieldName, value, formData) {
    const fieldRules = RULES[fieldName];
    if (!fieldRules) return { valid: true, errors: [] };

    const errors = [];
    for (const rule of fieldRules) {
      if (!rule.test(value, formData)) {
        errors.push({ msg: rule.msg, severity: rule.severity });
        // Stop at first error-level failure for this field
        if (rule.severity === 'error') break;
      }
    }

    return {
      valid:  errors.filter(e => e.severity === 'error').length === 0,
      errors,
    };
  }

  /**
   * Validate all fields in a form data object.
   * @param {object} formData - { amount, category, business, date, ... }
   * @returns {{ valid: boolean, fieldErrors: object, warnings: Array }}
   */
  function validateAll(formData) {
    let allValid = true;
    const fieldErrors = {};
    const warnings = [];

    for (const field of Object.keys(RULES)) {
      const result = validateField(field, formData[field], formData);
      fieldErrors[field] = result.errors;
      if (!result.valid) allValid = false;
      // Collect warnings separately
      result.errors
        .filter(e => e.severity === 'warning')
        .forEach(w => warnings.push({ field, ...w }));
    }

    return { valid: allValid, fieldErrors, warnings };
  }

  // ── Anomaly Detection ───────────────────────────────────────

  /**
   * Check if an amount is suspiciously high based on history.
   * @param {number} amount
   * @param {string} type - 'sale' or 'expense'
   * @param {string} businessId
   * @returns {{ flagged: boolean, reason: string|null, details: object }}
   */
  function checkAmountAnomaly(amount, type, businessId) {
    const n = parseFloat(amount);
    if (isNaN(n) || n <= 0) return { flagged: false, reason: null, details: {} };

    // Check 1: Absolute ceiling
    const tAbsolute = Config.get().thresholds.absoluteCeiling;
    if (n > tAbsolute) {
      return {
        flagged: true,
        reason: `Amount ₹${n.toLocaleString('en-IN')} exceeds the ₹${tAbsolute.toLocaleString('en-IN')} threshold.`,
        details: { check: 'absolute', threshold: tAbsolute, amount: n },
      };
    }

    // Check 2: Compare against historical average for same type + business
    const history = getHistory(type, businessId);
    if (history.length >= MIN_HISTORY) {
      const avg = history.reduce((s, t) => s + parseFloat(t.amount), 0) / history.length;
      const tMult = Config.get().thresholds.multiplierCeiling;
      const ceiling = avg * tMult;

      if (n > ceiling) {
        return {
          flagged: true,
          reason: `Amount ₹${n.toLocaleString('en-IN')} is ${(n / avg).toFixed(1)}× higher than your average of ₹${Math.round(avg).toLocaleString('en-IN')}.`,
          details: { check: 'average', average: avg, multiplier: (n / avg), ceiling, amount: n },
        };
      }
    }

    return { flagged: false, reason: null, details: {} };
  }

  /** Pull transactions from localStorage for anomaly comparison */
  function getHistory(type, businessId) {
    const allTxns = JSON.parse(localStorage.getItem('transactions') || '[]');
    return allTxns.filter(t =>
      t.type === type &&
      (businessId === 'all' || t.business_id === businessId) &&
      t.status !== 'rejected'
    );
  }

  // ── UI Helpers ──────────────────────────────────────────────

  /**
   * Apply validation result to a form field's DOM.
   * @param {HTMLElement} fieldWrapper - the .field container
   * @param {Array<{msg, severity}>} errors
   */
  function applyFieldUI(fieldWrapper, errors) {
    if (!fieldWrapper) return;

    const errorSpan = fieldWrapper.querySelector('.field-error');
    const firstError   = errors.find(e => e.severity === 'error');
    const firstWarning = errors.find(e => e.severity === 'warning');

    // Clear previous states
    fieldWrapper.classList.remove('has-error', 'has-warning');

    if (firstError) {
      fieldWrapper.classList.add('has-error');
      if (errorSpan) errorSpan.textContent = firstError.msg;
    } else if (firstWarning) {
      fieldWrapper.classList.add('has-warning');
      if (errorSpan) errorSpan.textContent = firstWarning.msg;
    } else {
      if (errorSpan) errorSpan.textContent = '';
    }
  }

  /**
   * Clear all validation UI from form.
   * @param {HTMLFormElement} form
   */
  function clearAllUI(form) {
    form.querySelectorAll('.field').forEach(f => {
      f.classList.remove('has-error', 'has-warning');
    });
    form.querySelectorAll('.field-error').forEach(e => {
      e.textContent = '';
    });
  }

  // ── Public API ──────────────────────────────────────────────
  return {
    validateField,
    validateAll,
    checkAmountAnomaly,
    applyFieldUI,
    clearAllUI,
  };
})();

// Make available globally
if (typeof window !== 'undefined') {
  window.Validator = Validator;
}
