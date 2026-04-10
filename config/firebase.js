import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js';

const env = (typeof import.meta !== 'undefined' && import.meta.env) ? import.meta.env : window;

export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || '',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: env.VITE_FIREBASE_APP_ID || ''
};

export function hasFirebaseEnv() {
  return Object.values(firebaseConfig).every(Boolean);
}

let instances = null;

export function getFirebaseInstances() {
  if (!hasFirebaseEnv()) {
    throw new Error('Missing VITE_FIREBASE_* environment variables.');
  }

  if (instances) return instances;
  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  const db = getFirestore(app);
  const auth = getAuth(app);
  instances = { app, db, auth };
  return instances;
}
