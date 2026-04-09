import { transactionService } from '../services/transactionService.js';

const MIN_HISTORY = 3;

export const validation = {
  validateField(fieldName, value) {
    const rules = getRules();
    const fieldRules = rules[fieldName] || [];
    const errors = [];

    for (const rule of fieldRules) {
      if (!rule.test(value)) {
        errors.push({ msg: rule.msg, severity: rule.severity });
        if (rule.severity === 'error') break;
      }
    }

    return { valid: errors.every((e) => e.severity !== 'error'), errors };
  },

  validateAll(formData) {
    const fields = ['amount', 'category', 'business', 'date'];
    const fieldErrors = {};
    let valid = true;
    fields.forEach((field) => {
      const result = this.validateField(field, formData[field]);
      fieldErrors[field] = result.errors;
      if (!result.valid) valid = false;
    });
    return { valid, fieldErrors };
  },

  applyFieldUI(fieldWrapper, errors) {
    if (!fieldWrapper) return;
    const errorSpan = fieldWrapper.querySelector('.field-error');
    const firstError = errors.find((e) => e.severity === 'error');
    const firstWarning = errors.find((e) => e.severity === 'warning');

    fieldWrapper.classList.remove('has-error', 'has-warning');
    if (firstError) {
      fieldWrapper.classList.add('has-error');
      if (errorSpan) errorSpan.textContent = firstError.msg;
      return;
    }
    if (firstWarning) {
      fieldWrapper.classList.add('has-warning');
      if (errorSpan) errorSpan.textContent = firstWarning.msg;
      return;
    }
    if (errorSpan) errorSpan.textContent = '';
  },

  clearAllUI(form) {
    form.querySelectorAll('.field').forEach((f) => f.classList.remove('has-error', 'has-warning'));
    form.querySelectorAll('.field-error').forEach((e) => { e.textContent = ''; });
  },

  async checkAmountAnomaly(amount, type, businessId) {
    const n = parseFloat(amount);
    if (!Number.isFinite(n) || n <= 0) return { flagged: false, reason: null, details: {} };

    const thresholds = window.Config.get().thresholds;
    if (n > thresholds.absoluteCeiling) {
      return {
        flagged: true,
        reason: `Amount ₹${n.toLocaleString('en-IN')} exceeds threshold ₹${thresholds.absoluteCeiling.toLocaleString('en-IN')}.`,
        details: { check: 'absolute', threshold: thresholds.absoluteCeiling, amount: n }
      };
    }

    const all = await transactionService.getTransactions();
    const history = all.filter((t) =>
      t.type === type &&
      (t.businessId || t.business_id) === businessId &&
      t.status !== 'rejected'
    );

    if (history.length >= MIN_HISTORY) {
      const avg = history.reduce((s, t) => s + (parseFloat(t.amount) || 0), 0) / history.length;
      const ceiling = avg * thresholds.multiplierCeiling;
      if (n > ceiling) {
        return {
          flagged: true,
          reason: `Amount ₹${n.toLocaleString('en-IN')} is unusually high vs avg ₹${Math.round(avg).toLocaleString('en-IN')}.`,
          details: { check: 'average', average: avg, ceiling, amount: n, multiplier: n / avg }
        };
      }
    }

    return { flagged: false, reason: null, details: {} };
  }
};

function getRules() {
  return {
    amount: [
      { test: (v) => v !== '' && v !== null && v !== undefined, msg: 'Amount is required.', severity: 'error' },
      { test: (v) => Number.isFinite(parseFloat(v)) && parseFloat(v) > 0, msg: 'Amount must be greater than 0.', severity: 'error' }
    ],
    category: [
      { test: (v) => v !== '' && v !== null, msg: 'Please select a category.', severity: 'error' }
    ],
    business: [
      { test: (v) => v !== '' && v !== null, msg: 'Please select a business.', severity: 'error' }
    ],
    date: [
      { test: (v) => v !== '' && v !== null, msg: 'Date is required.', severity: 'error' },
      { test: (v) => !isNaN(Date.parse(v)), msg: 'Enter a valid date.', severity: 'error' }
    ]
  };
}
