/**
 * BI + Accounting Control - Audit Logger
 * Persists audit events to Firestore.
 */

const AuditLog = (function () {
  'use strict';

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

  async function log(action, user, meta = {}) {
    const entry = {
      id: generateId(),
      action,
      user: user || 'system',
      timestamp: new Date().toISOString(),
      meta
    };

    try {
      if (window.FirebaseService) {
        await window.FirebaseService.addAuditLog(entry);
      }
    } catch (error) {
      console.error('Audit log write failed:', error);
    }

    return entry;
  }

  async function getAll() {
    try {
      if (window.FirebaseService) {
        return await window.FirebaseService.fetchAuditLogs();
      }
    } catch (error) {
      console.error('Audit log read failed:', error);
    }
    return [];
  }

  async function getAllDesc() {
    const logs = await getAll();
    return logs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  }

  async function query(filters = {}) {
    try {
      if (window.FirebaseService) {
        return await window.FirebaseService.fetchAuditLogs(filters);
      }
    } catch (error) {
      console.error('Audit query failed:', error);
    }
    return [];
  }

  async function summary() {
    const logs = await getAll();
    const counts = {};
    logs.forEach((l) => {
      counts[l.action] = (counts[l.action] || 0) + 1;
    });
    return counts;
  }

  async function clearAll() {
    try {
      if (window.FirebaseService) {
        await window.FirebaseService.clearAuditLogs();
      }
    } catch (error) {
      console.error('Audit clear failed:', error);
    }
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
