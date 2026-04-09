/**
 * BI + Accounting Control - Audit Logger
 * Centralised audit trail for system activity.
 */

const AuditLog = (function () {
  'use strict';

  const STORAGE_KEY = 'audit_logs';
  const ACTIONS = {
    TXN_CREATED: 'transaction_created',
    TXN_APPROVED: 'transaction_approved',
    TXN_REJECTED: 'transaction_rejected',
    TXN_EDITED: 'transaction_edited',
    TXN_DELETED: 'transaction_deleted',
    USER_LOGIN: 'user_login',
    USER_LOGOUT: 'user_logout',
    ANOMALY_FLAGGED: 'anomaly_flagged',
    ANOMALY_OVERRIDDEN: 'anomaly_overridden'
  };

  function log(action, user, meta = {}) {
    const entry = {
      id: generateId(),
      action,
      user: user || 'system',
      timestamp: new Date().toISOString(),
      meta
    };
    const logs = getAll();
    logs.push(entry);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(logs));
    return entry;
  }

  function getAll() {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  }

  function getAllDesc() {
    return getAll().sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  }

  function query(filters = {}) {
    let logs = getAllDesc();
    if (filters.action) logs = logs.filter((l) => l.action === filters.action);
    if (filters.user) logs = logs.filter((l) => (l.user || '').toLowerCase().includes(filters.user.toLowerCase()));
    if (filters.dateFrom) {
      const from = new Date(filters.dateFrom).getTime();
      logs = logs.filter((l) => new Date(l.timestamp).getTime() >= from);
    }
    if (filters.dateTo) {
      const to = new Date(filters.dateTo);
      to.setHours(23, 59, 59, 999);
      logs = logs.filter((l) => new Date(l.timestamp).getTime() <= to.getTime());
    }
    if (filters.txnId) logs = logs.filter((l) => l.meta && l.meta.txn_id === filters.txnId);
    return logs;
  }

  function summary() {
    const counts = {};
    getAll().forEach((l) => {
      counts[l.action] = (counts[l.action] || 0) + 1;
    });
    return counts;
  }

  function clearAll() {
    localStorage.removeItem(STORAGE_KEY);
  }

  function generateId() {
    return 'log_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function logTxnCreated(user, txn) {
    return log(ACTIONS.TXN_CREATED, user, {
      txn_id: txn.id,
      type: txn.type,
      amount: txn.amount,
      category: txn.category,
      business_id: txn.business_id,
      date: txn.date
    });
  }

  function logTxnApproved(user, txnId, txnSummary) {
    return log(ACTIONS.TXN_APPROVED, user, { txn_id: txnId, ...txnSummary });
  }

  function logTxnRejected(user, txnId, txnSummary) {
    return log(ACTIONS.TXN_REJECTED, user, { txn_id: txnId, ...txnSummary });
  }

  function logTxnEdited(user, txnId, changes) {
    return log(ACTIONS.TXN_EDITED, user, { txn_id: txnId, changes });
  }

  function logAnomalyFlagged(user, txnData, anomaly) {
    return log(ACTIONS.ANOMALY_FLAGGED, user, {
      amount: txnData.amount,
      reason: anomaly.reason,
      details: anomaly.details
    });
  }

  function logAnomalyOverridden(user, txnData) {
    return log(ACTIONS.ANOMALY_OVERRIDDEN, user, {
      amount: txnData.amount,
      category: txnData.category,
      business_id: txnData.business
    });
  }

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
    logAnomalyOverridden
  };
})();

if (typeof window !== 'undefined') {
  window.AuditLog = AuditLog;
}
