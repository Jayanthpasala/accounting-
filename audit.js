/**
 * BI + Accounting Control — Audit Logger
 * Centralised audit trail for all system activity.
 * Include this script before any page-specific scripts.
 */

const AuditLog = (function () {
  'use strict';

  const STORAGE_KEY = 'audit_logs';

  // ── Action Types ────────────────────────────────────────────
  const ACTIONS = {
    TXN_CREATED:    'transaction_created',
    TXN_APPROVED:   'transaction_approved',
    TXN_REJECTED:   'transaction_rejected',
    TXN_EDITED:     'transaction_edited',
    TXN_DELETED:    'transaction_deleted',
    USER_LOGIN:     'user_login',
    USER_LOGOUT:    'user_logout',
    ANOMALY_FLAGGED:'anomaly_flagged',
    ANOMALY_OVERRIDDEN:'anomaly_overridden',
  };

  // ── Core Logging ────────────────────────────────────────────

  /**
   * Write an audit log entry.
   * @param {string} action   - One of ACTIONS values
   * @param {string} user     - User who performed the action
   * @param {object} [meta]   - Additional context (txn id, old/new values, etc.)
   * @returns {object} The created log entry
   */
  function log(action, user, meta = {}) {
    const entry = {
      id:        generateId(),
      action:    action,
      user:      user || 'system',
      timestamp: new Date().toISOString(),
      meta:      meta,
    };

    const logs = getAll();
    logs.push(entry);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(logs));

    // Console trace for dev visibility
    console.log(`📋 AUDIT: [${action}] by ${entry.user}`, meta);

    return entry;
  }

  // ── Query Helpers ───────────────────────────────────────────

  /** Get all audit logs, newest first */
  function getAll() {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  }

  /** Get logs newest first */
  function getAllDesc() {
    return getAll().sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  }

  /**
   * Filter logs by criteria.
   * @param {object} filters - { action, user, dateFrom, dateTo, txnId }
   * @returns {Array}
   */
  function query(filters = {}) {
    let logs = getAllDesc();

    if (filters.action) {
      logs = logs.filter(l => l.action === filters.action);
    }
    if (filters.user) {
      logs = logs.filter(l => l.user.toLowerCase().includes(filters.user.toLowerCase()));
    }
    if (filters.dateFrom) {
      const from = new Date(filters.dateFrom);
      logs = logs.filter(l => new Date(l.timestamp) >= from);
    }
    if (filters.dateTo) {
      const to = new Date(filters.dateTo);
      to.setHours(23, 59, 59, 999);
      logs = logs.filter(l => new Date(l.timestamp) <= to);
    }
    if (filters.txnId) {
      logs = logs.filter(l => l.meta && l.meta.txn_id === filters.txnId);
    }

    return logs;
  }

  /** Get counts by action type */
  function summary() {
    const logs = getAll();
    const counts = {};
    logs.forEach(l => {
      counts[l.action] = (counts[l.action] || 0) + 1;
    });
    return counts;
  }

  /** Clear all audit logs */
  function clearAll() {
    localStorage.removeItem(STORAGE_KEY);
  }

  // ── Helpers ─────────────────────────────────────────────────
  function generateId() {
    return 'log_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  // ── Convenience Loggers ─────────────────────────────────────

  function logTxnCreated(user, txn) {
    return log(ACTIONS.TXN_CREATED, user, {
      txn_id:      txn.id,
      type:        txn.type,
      amount:      txn.amount,
      category:    txn.category,
      business_id: txn.business_id,
      date:        txn.date,
    });
  }

  function logTxnApproved(user, txnId, txnSummary) {
    return log(ACTIONS.TXN_APPROVED, user, {
      txn_id: txnId,
      ...txnSummary,
    });
  }

  function logTxnRejected(user, txnId, txnSummary) {
    return log(ACTIONS.TXN_REJECTED, user, {
      txn_id: txnId,
      ...txnSummary,
    });
  }

  function logTxnEdited(user, txnId, changes) {
    return log(ACTIONS.TXN_EDITED, user, {
      txn_id:  txnId,
      changes: changes,  // { field: { old, new } }
    });
  }

  function logAnomalyFlagged(user, txnData, anomaly) {
    return log(ACTIONS.ANOMALY_FLAGGED, user, {
      amount:  txnData.amount,
      reason:  anomaly.reason,
      details: anomaly.details,
    });
  }

  function logAnomalyOverridden(user, txnData) {
    return log(ACTIONS.ANOMALY_OVERRIDDEN, user, {
      amount:      txnData.amount,
      category:    txnData.category,
      business_id: txnData.business,
    });
  }

  // ── Public API ──────────────────────────────────────────────
  return {
    ACTIONS,
    log,
    getAll,
    getAllDesc,
    query,
    summary,
    clearAll,
    logTxnCreated,
    logTxnApproved,
    logTxnRejected,
    logTxnEdited,
    logAnomalyFlagged,
    logAnomalyOverridden,
  };
})();

if (typeof window !== 'undefined') {
  window.AuditLog = AuditLog;
}
