import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js';
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js';
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut
} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js';

const env = (typeof import.meta !== 'undefined' && import.meta.env) ? import.meta.env : window;

const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID
};

function assertConfig() {
  const missing = Object.entries(firebaseConfig)
    .filter(([, value]) => !value)
    .map(([key]) => key);

  if (missing.length) {
    throw new Error(`Missing Firebase config keys: ${missing.join(', ')}`);
  }
}

let app;
let db;
let auth;

try {
  assertConfig();
  app = initializeApp(firebaseConfig);
  db = getFirestore(app);
  auth = getAuth(app);
} catch (error) {
  console.error('Firebase initialization failed:', error);
}

function ensureReady() {
  if (!db || !auth) {
    throw new Error('Firebase is not initialized. Check VITE_FIREBASE_* environment values.');
  }
}

function mapDoc(snapshot) {
  return { id: snapshot.id, ...snapshot.data() };
}

function byCreatedAtDesc(a, b) {
  const aTs = new Date(a.created_at || a.timestamp || 0).getTime();
  const bTs = new Date(b.created_at || b.timestamp || 0).getTime();
  return bTs - aTs;
}

export const FirebaseService = {
  db,
  auth,

  onAuthStateChanged(callback) {
    ensureReady();
    return onAuthStateChanged(auth, callback);
  },

  async signIn(email, password) {
    ensureReady();
    const credential = await signInWithEmailAndPassword(auth, email, password);
    return credential.user;
  },

  async signOut() {
    ensureReady();
    await signOut(auth);
  },

  getCurrentUser() {
    ensureReady();
    return auth.currentUser;
  },

  async getUserProfile(uid) {
    ensureReady();
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    return { id: snap.id, ...snap.data() };
  },

  async upsertUserProfile(uid, data) {
    ensureReady();
    const ref = doc(db, 'users', uid);
    await setDoc(ref, data, { merge: true });
  },

  async upsertTransaction(txn) {
    ensureReady();
    if (!txn.id) throw new Error('Transaction id is required for upsertTransaction.');
    const ref = doc(db, 'transactions', txn.id);
    await setDoc(ref, { ...txn, updated_at: new Date().toISOString() }, { merge: true });
    return txn.id;
  },

  async updateTransaction(id, updates) {
    ensureReady();
    const ref = doc(db, 'transactions', id);
    await updateDoc(ref, { ...updates, updated_at: new Date().toISOString() });
  },

  async deleteTransaction(id) {
    ensureReady();
    const ref = doc(db, 'transactions', id);
    await deleteDoc(ref);
  },

  async fetchTransactions(filters = {}) {
    ensureReady();
    const txCol = collection(db, 'transactions');
    const constraints = [];

    if (filters.businessId && filters.businessId !== 'all') {
      constraints.push(where('business_id', '==', filters.businessId));
    }
    if (filters.date) {
      constraints.push(where('date', '==', filters.date));
    }

    let snapshots;
    if (constraints.length) {
      snapshots = await getDocs(query(txCol, ...constraints));
    } else {
      snapshots = await getDocs(txCol);
    }

    const txns = snapshots.docs.map(mapDoc).sort(byCreatedAtDesc);
    try {
      localStorage.setItem('transactions', JSON.stringify(txns));
    } catch (_) {}
    return txns;
  },

  async addAuditLog(entry) {
    ensureReady();
    const ref = collection(db, 'audit_logs');
    const payload = {
      ...entry,
      created_at: entry.created_at || new Date().toISOString(),
      created_at_server: serverTimestamp()
    };
    const result = await addDoc(ref, payload);
    return result.id;
  },

  async clearAuditLogs() {
    ensureReady();
    const logs = await getDocs(collection(db, 'audit_logs'));
    await Promise.all(logs.docs.map((d) => deleteDoc(doc(db, 'audit_logs', d.id))));
  },

  async fetchAuditLogs(filters = {}) {
    ensureReady();
    const col = collection(db, 'audit_logs');
    const constraints = [];

    if (filters.action) constraints.push(where('action', '==', filters.action));
    if (filters.user) constraints.push(where('user', '==', filters.user));

    let snapshots;
    if (constraints.length) {
      snapshots = await getDocs(query(col, ...constraints));
    } else {
      snapshots = await getDocs(col);
    }

    let logs = snapshots.docs.map(mapDoc).sort((a, b) => {
      const aTs = new Date(a.timestamp || a.created_at || 0).getTime();
      const bTs = new Date(b.timestamp || b.created_at || 0).getTime();
      return bTs - aTs;
    });

    if (filters.dateFrom) {
      const from = new Date(filters.dateFrom).getTime();
      logs = logs.filter((l) => new Date(l.timestamp || l.created_at || 0).getTime() >= from);
    }
    if (filters.dateTo) {
      const to = new Date(filters.dateTo);
      to.setHours(23, 59, 59, 999);
      logs = logs.filter((l) => new Date(l.timestamp || l.created_at || 0).getTime() <= to.getTime());
    }
    if (filters.txnId) {
      logs = logs.filter((l) => l.meta && l.meta.txn_id === filters.txnId);
    }

    try {
      localStorage.setItem('audit_logs', JSON.stringify(logs));
    } catch (_) {}
    return logs;
  }
};

if (typeof window !== 'undefined') {
  window.FirebaseService = FirebaseService;
}
